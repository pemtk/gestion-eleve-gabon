import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { DEMO_SCHOOL_ID, type StaffMember } from '@sge/shared';
import { auditLog, files, schoolAccess, staff } from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const ONE = '/school/staff/demo-staff-1';
const BANK = {
  kind: 'Compte bancaire',
  institution: 'Banque de Bangui',
  holder: 'Claire Moussavou',
  number: 'CF42 2000 1000 0112',
};

/** Photo et coordonnées bancaires du personnel : droits séparés, campus et traces. */
describe('Photo et coordonnées bancaires (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let a: string;
  let phones = 0;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    a = await c.token('etablissement');
  });

  const call = (
    method: 'get' | 'put' | 'delete',
    path: string,
    token = a,
    body?: object,
  ) => c.api()[method](path).set(c.as(token)).send(body);
  const limited = async (permissions: string[], campusId?: string) => {
    const id = `u-${++phones}`;
    const token = await createUser(app, {
      id,
      phone: `0620${String(1000 + phones)}`,
      role: 'etablissement',
      schoolId: DEMO_SCHOOL_ID,
    });
    await dbOf(app).insert(schoolAccess).values({
      userId: id,
      schoolId: DEMO_SCHOOL_ID,
      profile: 'Responsable RH',
      permissions,
      campusId,
    });
    return token;
  };
  const upload = async (kind = 'staff-photo') =>
    (
      await c
        .api()
        .post('/files')
        .set(c.as(a))
        .field('kind', kind)
        .attach('file', PNG, 'photo.png')
        .expect(201)
    ).body.id as string;

  it('ajoute, remplace et retire la photo, en supprimant l’ancienne', async () => {
    const first = await upload();
    await call('put', `${ONE}/photo`, a, { fileId: first }).expect(200);
    const member = (await call('get', ONE)).body as StaffMember;
    expect(member.photoFileId).toBe(first);
    expect(member.events[0]!.label).toBe('Photo enregistrée');
    await call('put', `${ONE}/photo`, a, {
      fileId: await upload('staff'),
    }).expect(400);
    const second = await upload();
    await call('put', `${ONE}/photo`, a, { fileId: second }).expect(200);
    await call('get', `/files/${first}`).expect(404);
    await call('put', `${ONE}/photo`, a, { fileId: null }).expect(200);
    expect(
      await dbOf(app).select().from(files).where(eq(files.id, second)),
    ).toEqual([]);
    expect(
      ((await call('get', ONE)).body as StaffMember).photoFileId,
    ).toBeNull();
  });

  it('montre la photo à ceux qui consultent le dossier et à la personne', async () => {
    const id = await upload();
    await call('put', '/school/staff/demo-staff-2/photo', a, {
      fileId: id,
    }).expect(200);
    const file = `/files/${id}`;
    await call('get', file, await c.token('enseignant')).expect(200);
    await call('get', file, await c.token('parent')).expect(404);
    await call('get', file, await limited(['staff.read'])).expect(200);
    await call('get', file, await limited(['communication'])).expect(404);
    const other = await limited(['staff.read', 'staff.write'], 'demo-campus-2');
    await call('get', file, other).expect(404);
    await call('put', `${ONE}/photo`, other, { fileId: null }).expect(404);
  });

  it('réserve les coordonnées bancaires à leur droit et trace chaque lecture', async () => {
    const path = `${ONE}/bank`;
    expect((await call('get', path).expect(200)).body).toEqual({
      details: null,
    });
    await call('put', path, a, { ...BANK, number: '12' }).expect(400);
    await call('put', path, a, BANK).expect(200);
    const clerk = await limited(['staff.read', 'salary.read', 'bank.manage']);
    expect(
      (await call('get', path, clerk).expect(200)).body.details,
    ).toMatchObject({ ...BANK, number: 'CF42200010000112' });
    const hr = await limited(['staff.read', 'staff.write', 'salary.read']);
    await call('get', path, hr).expect(403);
    // ni la fiche, ni la liste, ni l'historique ne contiennent le numéro
    for (const url of [ONE, '/school/staff', '/school/staff-export.csv'])
      expect((await call('get', url)).text).not.toMatch(
        /CF42|Banque de Bangui/,
      );
    const reads = await dbOf(app)
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'staff.bank.read'));
    expect(reads).toHaveLength(2);
    await call('delete', path).expect(200);
    expect((await call('get', path)).body.details).toBeNull();
  });

  it('montre à la personne son compte, numéro masqué, et s’efface après un départ', async () => {
    const path = '/school/staff/demo-staff-2/bank';
    await call('put', path, a, BANK).expect(200);
    const mine = await call(
      'get',
      '/me/staff/pay',
      await c.token('enseignant'),
    );
    expect(mine.body.bank).toEqual({ ...BANK, number: '•••• 0112' });
    await dbOf(app)
      .update(staff)
      .set({ archivedAt: new Date(), status: 'Parti' })
      .where(eq(staff.id, 'demo-staff-2'));
    await call('put', path, a, BANK).expect(409);
    await call('delete', path).expect(200);
  });
});
