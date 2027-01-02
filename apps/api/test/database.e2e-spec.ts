import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { client, createApp, dbOf, reset } from './helpers.js';
import { conversationMessages, students } from '../src/db/schema.js';

describe('Base de données PostgreSQL', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(() => reset(app));

  it('applique les migrations : toutes les tables existent', async () => {
    const { rows } = await dbOf(app).execute(
      sql`select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name in ('users','students','cases','conversation_messages','organizations')`,
    );
    expect(rows[0]).toMatchObject({ n: 5 });
  });

  it('conserve les données entre deux démarrages de l’API', async () => {
    const eleve = await c.token('etablissement');
    await c
      .api()
      .post('/school/classes')
      .set(c.as(eleve))
      .send({ level: 'Collège', name: '6ème D', capacity: 40 })
      .expect(201);
    await app.close();
    app = await (async () => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module.js');
      const m = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      const a = m.createNestApplication<INestApplication<App>>();
      await a.init();
      return a;
    })();
    c = client(app);
    const list = await c
      .api()
      .get('/school/classes')
      .set(c.as(await c.token('etablissement')))
      .expect(200);
    expect(list.body.map((x: { name: string }) => x.name)).toContain('6ème D');
  });

  it('refuse deux élèves avec le même code parent (contrainte UNIQUE)', async () => {
    const db = dbOf(app);
    const [first] = await db.select().from(students).limit(1);
    await expect(
      db.insert(students).values({
        id: 'dup',
        number: 'dup',
        schoolId: first!.schoolId,
        firstName: 'X',
        lastName: 'Y',
        classId: first!.classId,
        code: first!.code,
      }),
    ).rejects.toThrow();
  });

  it('ne valide une tâche qu’une seule fois même si deux requêtes arrivent ensemble', async () => {
    const t = await c.token('eleve');
    const send = () =>
      c
        .api()
        .post('/me/student/tasks/k1/complete')
        .set(c.as(t))
        .send({ evaluation: 'ok', seconds: 600 });
    const results = await Promise.all([send(), send(), send()]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 400, 400,
    ]);
    const trophies = await c
      .api()
      .get('/me/student/trophies')
      .set(c.as(t))
      .expect(200);
    expect(trophies.body.points).toBe(60); // 40 déjà acquis + 20, pas davantage
  });

  it('n’enregistre qu’un message pour un même clientId, même envoyé en parallèle', async () => {
    const t = await c.token('parent');
    const thread = (
      await c.api().get('/threads').set(c.as(t)).expect(200)
    ).body.find((x: { name: string }) => x.name === 'Administration').id;
    const send = () =>
      c
        .api()
        .post(`/threads/${thread}/messages`)
        .set(c.as(t))
        .send({ text: 'Bonjour', clientId: 'same-id' });
    await Promise.all([send(), send(), send()]);
    const rows = await dbOf(app)
      .select()
      .from(conversationMessages)
      .where(sql`${conversationMessages.clientId} = 'same-id'`);
    expect(rows).toHaveLength(1);
  });

  it('isole les conversations par profil', async () => {
    const parent = await c.token('parent');
    const prof = await c.token('enseignant');
    const thread = (
      await c.api().get('/threads').set(c.as(parent)).expect(200)
    ).body.find((x: { name: string }) => x.name === 'Administration').id;
    await c
      .api()
      .get(`/threads/${thread}/messages`)
      .set(c.as(parent))
      .expect(200);
    await c
      .api()
      .get(`/threads/${thread}/messages`)
      .set(c.as(prof))
      .expect(404);
  });

  it('historise les corrections de notes', async () => {
    const t = await c.token('etablissement');
    const before = (
      await c.api().get('/school/results').set(c.as(t)).expect(200)
    ).body.rows.find((r: { student: string }) => r.student === 'Aïcha Ondo');
    await c
      .api()
      .post(`/school/results/${before.id}/correct`)
      .set(c.as(t))
      .send({ value: 16, reason: 'Erreur de saisie' })
      .expect(201);
    await c
      .api()
      .post(`/school/results/${before.id}/correct`)
      .set(c.as(t))
      .send({ value: 17, reason: 'Deuxième relecture' })
      .expect(201);
    const row = (
      await c.api().get('/school/results').set(c.as(t)).expect(200)
    ).body.rows.find((r: { id: string }) => r.id === before.id);
    expect(row.value).toBe(17);
    expect(
      row.history.map((h: { from: number; to: number }) => [h.from, h.to]),
    ).toEqual([
      [15.5, 16],
      [16, 17],
    ]);
  });

  it('interdit en base de rattacher un élève à la classe d’une autre école (clé étrangère composite)', async () => {
    const db = dbOf(app);
    await expect(
      db.insert(students).values({
        id: 'x-cross',
        number: 'x-cross',
        schoolId: 'o6',
        firstName: 'X',
        lastName: 'Y',
        classId: '3b',
        code: '999999',
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(students).values({
        id: 'x-ok',
        number: 'x-ok',
        schoolId: 'o6',
        firstName: 'X',
        lastName: 'Y',
        classId: 'b6a',
        code: '999998',
      }),
    ).resolves.toBeDefined();
  });
});
