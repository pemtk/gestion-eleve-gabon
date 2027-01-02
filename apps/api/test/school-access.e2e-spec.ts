import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import {
  DEMO_PASSWORD,
  DEMO_USERS,
  SCHOOL_PROFILES,
  SECOND_SCHOOL_DIRECTOR,
  todayIso,
  type SchoolAccessRow,
  type SchoolPermission,
  type SchoolProfile,
} from '@sge/shared';
import { hashPassword } from '../src/auth/password.js';
import { auditLog, users } from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

const PERSON = {
  firstName: 'Judith',
  lastName: 'Ngaïssona',
  category: 'Administratif',
  jobTitle: 'Secrétaire',
};
const CAMPUS = 'demo-campus-2';

/** Accès séparés de l'espace établissement : chaque profil n'atteint que ce que ses droits permettent, côté serveur. */
describe('Accès à l’espace établissement (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let director: string;
  let phones = 0;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    director = await c.token('etablissement');
  });

  type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
  const call = (method: Method, path: string, token: string, body?: object) =>
    c.api()[method](path).set(c.as(token)).send(body);
  const login = (phone: string) =>
    c
      .api()
      .post('/auth/login')
      .send({ mode: 'password', phone, password: DEMO_PASSWORD });
  /** Invite une personne puis active son compte, comme après le code SMS. */
  const join = async (
    profile: SchoolProfile,
    permissions: SchoolPermission[] = SCHOOL_PROFILES[profile],
    campusId: string | null = null,
  ) => {
    const phone = `+2417${String(1000000 + ++phones)}`;
    const { id } = (
      await call('post', '/school/accesses', director, {
        name: `Test ${profile}`,
        phone,
        profile,
        permissions,
        campusId,
      }).expect(201)
    ).body as { id: string };
    await dbOf(app)
      .update(users)
      .set({ activated: true, passwordHash: hashPassword(DEMO_PASSWORD) })
      .where(eq(users.id, id));
    const session = (await login(phone).expect(201)).body;
    return {
      id,
      phone,
      token: session.accessToken as string,
      refreshToken: session.refreshToken as string,
    };
  };
  const menu = async (token: string) =>
    (await call('get', '/nav', token).expect(200)).body.map(
      (item: { to: string }) => item.to,
    ) as string[];

  it('chaque profil a son menu et rien d’autre', async () => {
    const accountant = await join('Comptable');
    expect(await menu(accountant.token)).toEqual([
      '/ecole/personnel',
      '/ecole/paie',
      '/ecole/avances',
      '/ecole/rapports',
      '/ecole/scolarite',
      '/ecole/notifications',
    ]);
    const censor = await join('Censeur');
    expect(await menu(censor.token)).toEqual([
      '/ecole/heures',
      '/ecole/rapports',
      '/ecole/configuration?tab=classes',
      '/ecole/emplois-du-temps',
      '/ecole/absences',
      '/ecole/resultats',
      '/ecole/bulletins',
      '/ecole/configuration',
      '/ecole/notifications',
    ]);
    expect(await menu((await join('Secrétariat')).token)).toEqual([
      '/ecole/utilisateurs',
      '/ecole/annonces',
      '/ecole/messages',
      '/ecole/notifications',
    ]);
    const everything = await menu(director);
    expect(everything).toContain('/ecole/acces');
    expect(await menu((await join('Directeur général')).token)).toEqual(
      everything,
    );
  });

  it('les dossiers de vie scolaire demandent leur propre droit', async () => {
    const hr = await join('Responsable RH', ['staff.read']);
    await call('get', '/school/referent', hr.token).expect(403);
    const counsellor = await join('Référent vie scolaire', ['cases.manage']);
    const { body } = await call(
      'get',
      '/school/referent',
      counsellor.token,
    ).expect(200);
    expect(body.candidates.length).toBeGreaterThan(1);
    await call('get', '/school/students', counsellor.token).expect(403);
  });

  it('une route sans droit déclaré est refusée à tout accès limité, même avec tous les droits', async () => {
    const { token } = await join(
      'Responsable RH',
      SCHOOL_PROFILES['Directeur général'],
    );
    for (const [method, path] of [
      ['get', '/dashboard/ecole'],
      ['get', '/dashboard/ecole/network'],
      ['put', '/school/referent'],
      ['get', '/school/audit-log'],
      ['get', '/school/pilot-metrics'],
      ['get', '/school/visit-reports'],
      ['get', '/school/accesses'],
      ['post', '/school/accesses'],
      ['put', '/school/years'],
      ['post', '/school/years/x/activate'],
      ['put', '/school/photo-settings'],
      ['post', '/school/subscription/request'],
    ] as [Method, string][])
      await call(method, path, token, {}).expect(403);
    await call('get', '/school/profile', token).expect(200);
    await call('get', '/auth/me', token).expect(200);
  });

  it('le comptable voit les salaires sans rien modifier ; le censeur ne voit pas le personnel', async () => {
    const accountant = (await join('Comptable')).token;
    const contracts = '/school/staff/demo-staff-1/contracts';
    expect(
      (await call('get', contracts, accountant).expect(200)).body[0].baseSalary,
    ).toBe('320000.00');
    await call('post', '/school/staff', accountant, PERSON).expect(403);
    await call(
      'delete',
      '/school/staff-contracts/demo-contract-4',
      accountant,
    ).expect(403);
    await call('get', '/school/students', accountant).expect(403);
    await call('get', '/school/results', accountant).expect(403);
    await call('get', '/threads', accountant).expect(403);

    const censor = (await join('Censeur')).token;
    await call('get', '/school/classes', censor).expect(200);
    await call('get', '/school/teachers', censor).expect(200);
    await call('post', '/school/teachers/invite', censor, {}).expect(403);
    for (const path of [
      'staff',
      'staff-summary',
      'staff-export.csv',
      'staff/demo-staff-1',
    ])
      await call('get', `/school/${path}`, censor).expect(403);
    await call('get', contracts, censor).expect(403);
  });

  it('sans le droit de voir les salaires, les contrats restent invisibles, fichiers compris', async () => {
    const { token } = await join('Responsable RH', [
      'staff.read',
      'staff.write',
    ]);
    const send = async (as: string, category: string) => {
      const file = (
        await c
          .api()
          .post('/files')
          .set(c.as(as))
          .field('kind', 'staff')
          .attach('file', Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj'), {
            filename: 'a.pdf',
            contentType: 'application/pdf',
          })
          .expect(201)
      ).body.id as string;
      const res = await call(
        'post',
        '/school/staff/demo-staff-1/documents',
        as,
        {
          category,
          fileId: file,
        },
      );
      return { file, status: res.status, id: res.body.id as string };
    };
    const contract = await send(director, 'Contrat');
    const diploma = await send(director, 'Diplôme');
    await call('get', '/school/staff/demo-staff-1/contracts', token).expect(
      403,
    );
    const seen = (
      await call('get', '/school/staff/demo-staff-1', token).expect(200)
    ).body;
    expect(seen.documents.map((d: { id: string }) => d.id)).toEqual([
      diploma.id,
    ]);
    await call('get', `/files/${diploma.file}`, token).expect(200);
    await call('get', `/files/${contract.file}`, token).expect(404);
    await call('get', `/files/${contract.file}/url`, token).expect(404);
    await call(
      'delete',
      `/school/staff-documents/${contract.id}`,
      token,
    ).expect(404);
    expect((await send(token, 'Contrat')).status).toBe(403);
    expect((await send(token, 'Diplôme')).status).toBe(201);
  });

  it('un responsable de campus n’atteint que le personnel de son campus', async () => {
    const { token } = await join(
      'Responsable de campus',
      ['staff.write', 'staff.archive', 'contracts.write'],
      CAMPUS,
    );
    const list = (await call('get', '/school/staff', token).expect(200)).body;
    expect(list.rows.map((r: { id: string }) => r.id)).toEqual([
      'demo-staff-4',
    ]);
    expect(
      (await call('get', '/school/staff?campusId=demo-campus-1', token)).body
        .total,
    ).toBe(0);
    expect(
      (await call('get', '/school/staff-export.csv', token)).text,
    ).not.toContain('Moussavou');
    expect(
      (await call('get', '/school/staff-summary', token)).body,
    ).toMatchObject({
      active: 1,
      contractsToHandle: 1,
      teachersWithoutFile: 0,
    });
    expect(
      (await call('get', '/school/staff-contracts', token)).body,
    ).toHaveLength(1);
    expect(
      (await call('get', '/school/staff-structure', token)).body,
    ).toMatchObject({
      campuses: [{ id: CAMPUS, staffCount: 1 }],
      managers: [{ id: 'demo-staff-4' }],
      freeTeachers: [],
    });
    const other = '/school/staff/demo-staff-1';
    await call('get', other, token).expect(404);
    await call('get', `${other}/contracts`, token).expect(404);
    await call('put', other, token, { ...PERSON, campusId: CAMPUS }).expect(
      404,
    );
    await call('post', `${other}/archive`, token, {
      leftOn: todayIso(),
      reason: 'x',
    }).expect(404);
    await call(
      'post',
      '/school/staff-contracts/demo-contract-3/terminate',
      token,
      {
        terminatedOn: todayIso(),
        reason: 'x',
      },
    ).expect(404);
    await call('post', '/school/staff-from-teachers', token).expect(403);

    await call('post', '/school/staff', token, PERSON).expect(403);
    await call('post', '/school/staff', token, {
      ...PERSON,
      campusId: 'demo-campus-1',
    }).expect(403);
    await call('post', '/school/staff', token, {
      ...PERSON,
      campusId: CAMPUS,
      managerId: 'demo-staff-1',
    }).expect(404);
    await call('post', '/school/staff', token, {
      ...PERSON,
      campusId: CAMPUS,
    }).expect(201);
    // l'import place d'office les personnes sur son campus, et nulle part ailleurs
    const row = { line: 2, ...PERSON, lastName: 'Importée' };
    const refused = await call('post', '/school/staff-import', token, {
      rows: [{ ...row, campus: 'Campus principal' }],
    }).expect(200);
    expect(refused.body.created).toBe(0);
    await call('post', '/school/staff-import', token, { rows: [row] }).expect(
      200,
    );
    expect(
      (await call('get', '/school/staff?q=Importée', token)).body.rows,
    ).toMatchObject([{ campus: 'Annexe' }]);
    // il ne peut pas non plus faire sortir quelqu'un de son campus
    await call('put', '/school/staff/demo-staff-4', token, {
      ...PERSON,
      campusId: 'demo-campus-1',
    }).expect(403);
  });

  it('un changement ou un retrait s’applique tout de suite, et reste tracé', async () => {
    const { id, phone, token, refreshToken } = await join('Comptable');
    const path = `/school/accesses/${id}`;
    await call('put', path, director, {
      profile: 'Comptable',
      permissions: ['staff.read'],
    }).expect(200);
    await call('get', '/school/staff', token).expect(200);
    await call('get', '/school/staff/demo-staff-1/contracts', token).expect(
      403,
    );

    await call('post', `${path}/revoke`, director).expect(201);
    await call('get', '/school/staff', token).expect(401);
    await c.api().post('/auth/refresh').send({ refreshToken }).expect(401);
    expect((await login(phone).expect(401)).body.message).toMatch(/retiré/);
    await call('post', `${path}/revoke`, director).expect(409);
    await call('post', `${path}/restore`, director).expect(201);
    await login(phone).expect(201);

    const trace = await dbOf(app)
      .select({ action: auditLog.action, outcome: auditLog.outcome })
      .from(auditLog)
      .where(
        and(eq(auditLog.resourceType, 'access'), eq(auditLog.resourceId, id)),
      );
    expect(trace.map((row) => `${row.action}:${row.outcome}`)).toEqual([
      'access.invite:ok',
      'access.update:ok',
      'access.revoke:ok',
      'access.revoke:refuse',
      'access.restore:ok',
    ]);
  });

  it('protège la direction, soi-même et les autres écoles', async () => {
    const manager = await join('Directeur général');
    const founder = `/school/accesses/${DEMO_USERS.etablissement.id}`;
    await call('post', `${founder}/revoke`, manager.token).expect(404);
    await call(
      'post',
      `/school/accesses/${manager.id}/revoke`,
      manager.token,
    ).expect(403);
    const rows = (await call('get', '/school/accesses', director).expect(200))
      .body as SchoolAccessRow[];
    expect(rows.map((r) => [r.profile, r.editable])).toEqual(
      expect.arrayContaining([
        ['Direction', false],
        ['Directeur général', true],
      ]),
    );

    const other = (await login(SECOND_SCHOOL_DIRECTOR.phone).expect(201)).body
      .accessToken;
    expect((await call('get', '/school/accesses', other)).body).toHaveLength(1);
    const access = { profile: 'Comptable', permissions: ['staff.read'] };
    await call('put', `/school/accesses/${manager.id}`, other, access).expect(
      404,
    );
    await call('post', `/school/accesses/${manager.id}/revoke`, other).expect(
      404,
    );
    await call('post', '/school/accesses', other, {
      ...access,
      name: 'X',
      phone: '+23670999999',
      campusId: CAMPUS,
    }).expect(400);
    // l'échec n'a pas laissé de compte derrière lui
    expect(await dbOf(app).$count(users, eq(users.phone, '+23670999999'))).toBe(
      0,
    );
  });

  it('un enseignant n’écrit qu’aux comptes de l’école qui peuvent lire ses messages', async () => {
    await join('Comptable');
    await join('Secrétariat');
    const teacher = await c.token('enseignant');
    const labels = (
      await call('get', '/threads/contacts', teacher).expect(200)
    ).body.map((contact: { label: string }) => contact.label);
    expect(labels).toEqual(
      expect.arrayContaining(['Direction', 'Secrétariat']),
    );
    expect(labels).not.toContain('Comptable');
  });
});
