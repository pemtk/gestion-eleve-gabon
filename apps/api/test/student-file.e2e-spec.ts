import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { DEMO_PASSWORD, DEMO_USERS } from '@sge/shared';
import { students, users } from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

/** Fiche de l'élève : inscription sans téléphone, personnes à joindre, matricule et compte selon le téléphone. */
describe('Fiche élève (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    school = await c.token('etablissement');
  });
  const mother = {
    name: 'Ruth Ngaro',
    relation: 'Mère',
    phone: '+236 75 00 00 01',
  };
  const petit = { firstName: 'Petit', lastName: 'Ngaro', classId: '3b' };
  const create = (body: object) =>
    c.api().post('/school/students').set(c.as(school)).send(body);
  const patch = (id: string, body: object) =>
    c.api().patch(`/school/students/${id}`).set(c.as(school)).send(body);
  const list = async () =>
    (await c.api().get('/school/students').set(c.as(school)).expect(200))
      .body as {
      id: string;
      firstName: string;
      number: string;
      phone: string | null;
      activated: boolean;
      contacts: object[];
    }[];
  const importCsv = async (...lines: string[]) =>
    (
      await c
        .api()
        .post('/school/students/import/confirm')
        .set(c.as(school))
        .send({
          csv: [
            'nom;prénom;classe;date de naissance;parent;lien;téléphone du parent',
            ...lines,
          ].join('\n'),
        })
        .expect(201)
    ).body as {
      imported: number;
      skippedRows: { line: number; reason: string }[];
    };

  it('inscrit deux frères sans téléphone, avec le même parent à joindre', async () => {
    const { body } = await create({
      ...petit,
      phone: '',
      sex: 'M',
      birthDate: '2015-03-05',
      contacts: [mother],
    }).expect(201);
    expect(body.smsSent).toBe(false);
    await create({
      ...petit,
      firstName: 'Grand',
      classId: '4a',
      contacts: [mother],
    }).expect(201);
    const rows = (await list()).filter((s) =>
      ['Petit', 'Grand'].includes(s.firstName),
    );
    expect(rows).toHaveLength(2);
    for (const row of rows)
      expect(row).toMatchObject({
        phone: null,
        activated: false,
        contacts: [{ ...mother, phone: '+23675000001' }],
      });
    expect(new Set(rows.map((r) => r.number)).size).toBe(2);
    // Sans téléphone, aucun compte n'est créé et aucune invitation ne part.
    expect(
      await dbOf(app)
        .select()
        .from(users)
        .where(eq(users.phone, '+23675000001')),
    ).toEqual([]);
    await c
      .api()
      .post(`/school/students/${body.student.id}/send-code`)
      .set(c.as(school))
      .expect(409);
    // Son code rattache quand même un parent.
    const parent = await c.token('parent');
    await c
      .api()
      .post('/me/parent/children/link')
      .set(c.as(parent))
      .send({ mode: 'code', code: body.student.code, relation: 'mère' })
      .expect(201);
    await c
      .api()
      .get(`/me/parent/children/${body.student.id}`)
      .set(c.as(parent))
      .expect(200);
  });

  it('matricule : automatique, saisi, jamais partagé dans l’école, même à plusieurs en même temps', async () => {
    await create({ ...petit, number: '2026-14' }).expect(201);
    const { body } = await create({
      ...petit,
      firstName: 'Autre',
      number: '2026-14',
    }).expect(409);
    expect(body.message).toContain('2026-14');
    await Promise.all(
      ['A', 'B', 'C', 'D'].map((firstName) =>
        create({ ...petit, firstName }).expect(201),
      ),
    );
    const numbers = (await list()).map((s) => s.number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('un téléphone ajouté ouvre un compte ; retiré, il le ferme et libère le numéro', async () => {
    const { id } = (await create(petit).expect(201)).body.student;
    await patch(id, { ...petit, phone: '07 66 10 01' }).expect(200);
    const account = async () =>
      (
        await dbOf(app)
          .select({ u: users })
          .from(students)
          .innerJoin(users, eq(users.id, students.userId))
          .where(eq(students.id, id))
      )[0]?.u;
    expect(await account()).toMatchObject({
      phone: '+24107661001',
      role: 'eleve',
    });

    await patch(id, { ...petit, phone: '' }).expect(200);
    expect((await account())?.disabledAt).not.toBeNull();
    // Le numéro, souvent celui du parent, peut de nouveau servir.
    await create({ ...petit, firstName: 'Bis', phone: '07 66 10 01' }).expect(
      201,
    );
    await patch(id, { ...petit, phone: '07 66 10 02' }).expect(200);
    expect(await account()).toMatchObject({
      phone: '+24107661002',
      disabledAt: null,
      activated: false,
      passwordHash: null,
    });
  });

  it('l’ancien mot de passe n’ouvre plus le compte quand le numéro a été retiré puis changé', async () => {
    const aicha = (await list()).find((s) => s.firstName === 'Aïcha')!;
    const body = { firstName: 'Aïcha', lastName: 'Ondo', classId: '3b' };
    await patch(aicha.id, { ...body, phone: '' }).expect(200);
    await patch(aicha.id, { ...body, phone: '07 66 10 03' }).expect(200);
    for (const phone of [DEMO_USERS.eleve.phone, '+24107661003'])
      await c
        .api()
        .post('/auth/login')
        .send({ mode: 'password', phone, password: DEMO_PASSWORD })
        .expect(401);
  });

  it('une modification partielle garde les autres renseignements', async () => {
    const { id } = (
      await create({
        ...petit,
        birthPlace: 'Bangui',
        contacts: [mother],
      }).expect(201)
    ).body.student;
    await patch(id, { ...petit, classId: '4a' }).expect(200);
    expect((await list()).find((s) => s.id === id)).toMatchObject({
      birthPlace: 'Bangui',
      contacts: [{ name: 'Ruth Ngaro' }],
    });
    await patch(id, { ...petit, contacts: [] }).expect(200);
    expect((await list()).find((s) => s.id === id)?.contacts).toEqual([]);
  });

  it('importer deux fois le même fichier n’inscrit personne en double', async () => {
    const lines = [
      'Ngaro;Petit;3ème B;05/03/2015;Ruth Ngaro;Mère;+236 75 00 00 01',
      'Ngaro;Grand;3ème B;;Ruth Ngaro;Mère;+236 75 00 00 01',
    ];
    expect(await importCsv(...lines)).toMatchObject({
      imported: 2,
      skippedRows: [],
    });
    expect(
      // Un homonyme né un autre jour est bien un autre élève.
      await importCsv(...lines, 'NGARO;petit;3ème B;06/07/2014;;;'),
    ).toMatchObject({
      imported: 1,
      skippedRows: [
        { line: 2, reason: 'Déjà inscrit dans la classe' },
        { line: 3, reason: 'Déjà inscrit dans la classe' },
      ],
    });
  });

  it('les élèves sans téléphone ne comptent pas dans l’activation des comptes', async () => {
    const before = (
      await c.api().get('/dashboard/ecole').set(c.as(school)).expect(200)
    ).body.kpis[0];
    await create(petit).expect(201);
    const after = (
      await c.api().get('/dashboard/ecole').set(c.as(school)).expect(200)
    ).body.kpis[0];
    expect(after).toMatchObject({ value: before.value, unit: before.unit });
    const without = (await list()).filter((s) => !s.phone).length;
    expect(after.sub).toContain(`${without} sans téléphone`);
  });
});
