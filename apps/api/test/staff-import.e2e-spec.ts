import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import type { StaffImportResult, StaffListResult } from '@sge/shared';
import { auditLog, staff, teachers } from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

const line = (n: number, patch: object = {}) => ({
  line: n,
  firstName: `Prénom${n}`,
  lastName: `Nom${n}`,
  category: 'Surveillant',
  jobTitle: 'Portier',
  ...patch,
});

/** Import du personnel : tout ou rien, sans doublon, avec les droits et le campus de la personne. */
describe('Import du personnel (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let a: string;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    a = await c.token('etablissement');
  });

  const post = (path: string, body: object, token = a) =>
    c.api().post(`/school/${path}`).set(c.as(token)).send(body);
  const send = async (rows: object[], token = a) =>
    (await post('staff-import', { rows }, token).expect(200))
      .body as StaffImportResult;
  const list = async () =>
    (await c.api().get('/school/staff').set(c.as(a)).expect(200))
      .body as StaffListResult;

  it('crée les dossiers, numérote à la suite et garde une trace', async () => {
    const rows = [
      line(2),
      line(3, { number: 'P-0005', campus: 'annexe', department: 'SCIENCES' }),
      line(4, { hiredOn: '01/09/2024', phone: '07 11 22 33' }),
    ];
    expect(
      (await post('staff-import/check', { rows }).expect(200)).body,
    ).toEqual({ errors: [] });
    expect((await list()).total).toBe(4);
    expect(await send(rows)).toEqual({ created: 3, linked: 0, errors: [] });

    const found = (await list()).rows;
    const by = (name: string) => found.find((row) => row.lastName === name)!;
    expect(by('Nom3')).toMatchObject({
      number: 'P-0005',
      campus: 'Annexe',
      department: 'Sciences',
    });
    expect([by('Nom2').number, by('Nom4').number]).toEqual([
      'P-0006',
      'P-0007',
    ]);
    const file = (
      await c
        .api()
        .get(`/school/staff/${by('Nom4').id}`)
        .set(c.as(a))
    ).body;
    expect(file).toMatchObject({
      hiredOn: '2024-09-01',
      phone: '+24107112233',
    });
    expect(file.events[0].label).toBe('Dossier importé depuis un fichier');
    const [trace] = await dbOf(app)
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'staff.import'));
    expect(trace).toMatchObject({ outcome: 'ok', details: { created: 3 } });
  });

  it('n’enregistre rien si une ligne est en erreur', async () => {
    const result = await send([line(2), line(3, { campus: 'Nord' })]);
    expect(result).toEqual({
      created: 0,
      linked: 0,
      errors: [{ line: 3, message: 'Campus inconnu : Nord' }],
    });
    expect((await list()).total).toBe(4);
  });

  it('un même fichier envoyé deux fois en même temps n’est enregistré qu’une fois', async () => {
    const rows = [line(2), line(3)];
    const results = await Promise.all([send(rows), send(rows)]);
    expect(results.map((result) => result.created).sort()).toEqual([0, 2]);
    expect((await list()).total).toBe(6);
  });

  it('relie un enseignant à son compte, une seule fois', async () => {
    const [teacher] = await dbOf(app)
      .insert(teachers)
      .values({
        id: 't-import',
        schoolId: (await dbOf(app).select().from(staff))[0]!.schoolId,
        name: 'Ida Koumba',
        phone: '+24107998877',
        status: 'Actif',
      })
      .returning();
    const person = { category: 'enseignant', phone: '07 99 88 77' };
    expect(await send([line(2, person), line(3, person)])).toMatchObject({
      created: 2,
      linked: 1,
    });
    expect(
      await dbOf(app)
        .select()
        .from(staff)
        .where(eq(staff.teacherId, teacher!.id)),
    ).toHaveLength(1);
  });

  it('accepte 500 lignes, pas une de plus, et demande le droit de modifier les dossiers', async () => {
    const rows = Array.from({ length: 501 }, (_, index) =>
      line(index + 2, { address: 'Quartier des Martyrs, '.repeat(5) }),
    );
    await post('staff-import/check', { rows }).expect(400);
    expect((await send(rows.slice(0, 500))).created).toBe(500);
    await post(
      'staff-import',
      { rows: [line(2)] },
      await c.token('enseignant'),
    ).expect(403);
  });
});
