import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { students } from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

/** Coefficients, moyennes, appréciations et bulletins, de la saisie du professeur au téléphone du parent. */
describe('Bulletins scolaires (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;
  let teacher: string;
  let parent: string;
  let year: string;
  const MATHS = 'Mathématiques';
  const scope = () =>
    `classId=3b&year=${encodeURIComponent(year)}&trimester=T1`;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    school = await c.token('etablissement');
    teacher = await c.token('enseignant');
    parent = await c.token('parent');
    year = (await get(school, '/school/report-cards')).year;
  });
  const get = async (token: string, path: string, status = 200) =>
    (await c.api().get(path).set(c.as(token)).expect(status)).body;
  const put = (token: string, path: string, body: object) =>
    c.api().put(path).set(c.as(token)).send(body);
  const publish = () =>
    c
      .api()
      .post('/school/report-cards/publish')
      .set(c.as(school))
      .send({ classId: '3b', year, trimester: 'T1' });
  const rows = async () =>
    (await get(school, `/school/report-cards?${scope()}`)).rows as {
      studentId: string;
      name: string;
      average: number | null;
      rank: number | null;
      status: string;
      appreciation: string;
    }[];
  const aicha = async () =>
    (await rows()).find((row) => row.name === 'Ondo Aïcha')!;
  const setCoefficient = (
    classId: string | null,
    coefficient: number | null,
    subject = MATHS,
  ) =>
    put(school, '/school/coefficients', {
      classId,
      coefficients: [{ subject, coefficient }],
    });

  it('un coefficient réglé par l’école, puis par la classe, change la moyenne de l’élève', async () => {
    const pupil = await c.token('eleve');
    const results = () => get(pupil, '/me/student/results?trimester=T1');
    const expected = (r: {
      subjects: { average: number; coefficient: number }[];
    }) =>
      r.subjects.reduce((n, s) => n + s.average * s.coefficient, 0) /
      r.subjects.reduce((n, s) => n + s.coefficient, 0);
    const coefficient = async () =>
      (await results()).subjects.find(
        (s: { subject: string }) => s.subject === MATHS,
      ).coefficient;

    await setCoefficient(null, 7).expect(200);
    expect(await coefficient()).toBe(7);
    await setCoefficient('3b', 10).expect(200);
    await setCoefficient('4a', 2).expect(200);
    expect(await coefficient()).toBe(10);
    const after = await results();
    expect(after.average).toBeCloseTo(expected(after), 2);
    expect((await aicha()).average).toBe(after.average);

    // Effacer la valeur de la classe revient à celle de l'école, puis à 1.
    await setCoefficient('3b', null).expect(200);
    expect(await coefficient()).toBe(7);
    await setCoefficient(null, null).expect(200);
    expect(await coefficient()).toBe(1);
    await setCoefficient(null, 0).expect(400);
    await setCoefficient('inconnue', 2).expect(404);
  });

  it('classe les élèves, ex æquo compris, et laisse sans rang ceux qui n’ont pas de note', async () => {
    const list = await rows();
    const graded = list.filter((row) => row.average !== null);
    expect(graded.length).toBeGreaterThan(1);
    for (const row of graded)
      expect(row.rank).toBe(
        1 + graded.filter((other) => other.average! > row.average!).length,
      );
    for (const row of list.filter((r) => r.average === null))
      expect(row).toMatchObject({ rank: null, status: 'Sans note' });
  });

  it('publie : la famille voit le bulletin figé, l’ouvre en PDF, et une correction demande de republier', async () => {
    const kid = (await aicha()).studentId;
    expect(await get(parent, `/me/report-cards?studentId=${kid}`)).toEqual([]);
    await put(school, `/school/report-cards/${kid}/appreciation`, {
      year,
      trimester: 'T1',
      text: 'Trimestre encourageant.',
    }).expect(200);
    await publish().expect(201);
    const before = await aicha();
    expect(before).toMatchObject({
      status: 'Publié',
      appreciation: 'Trimestre encourageant.',
    });
    const [card] = await get(parent, `/me/report-cards?studentId=${kid}`);
    expect(card).toMatchObject({ average: before.average, trimester: 'T1' });
    expect(await get(await c.token('eleve'), '/me/report-cards')).toHaveLength(
      1,
    );
    const notices = JSON.stringify(await get(parent, '/notifications'));
    expect(notices).toContain('Bulletin disponible pour Aïcha');

    const { url } = await get(parent, `/me/report-cards/${card.id}/url`);
    const path = url.replace(/^.*\/api/, '');
    const pdf = await c.api().get(path).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    await c
      .api()
      .get(path.replace(/sig=.{4}/, 'sig=AAAA'))
      .expect(404);

    // Rien n'a changé : rien à publier. Puis un coefficient change : le bulletin publié ne bouge pas tout seul.
    await publish().expect(400);
    await setCoefficient('3b', 19).expect(200);
    expect((await aicha()).status).toBe('À republier');
    expect(
      (await get(parent, `/me/report-cards?studentId=${kid}`))[0].average,
    ).toBe(before.average);
    await publish().expect(201);
    const after = await aicha();
    expect(after.status).toBe('Publié');
    expect(
      (await get(parent, `/me/report-cards?studentId=${kid}`))[0],
    ).toMatchObject({ id: card.id, average: after.average });
    // Une seule notification par bulletin.
    expect(
      JSON.stringify(await get(parent, '/notifications')).split(
        'Bulletin disponible pour Aïcha',
      ),
    ).toHaveLength(2);
  });

  it('l’enseignant écrit ses appréciations, pour sa matière et ses élèves seulement', async () => {
    const mine = (await get(teacher, '/me/teacher/classes'))[0];
    const path = `/me/teacher/remarks?classId=${mine.id}&subject=${encodeURIComponent(mine.subject)}&trimester=T1`;
    const { students: pupils } = await get(teacher, path);
    const body = {
      classId: mine.id,
      subject: mine.subject,
      trimester: 'T1',
      remarks: [{ studentId: pupils[0].id, text: 'Travail régulier.' }],
    };
    await put(teacher, '/me/teacher/remarks', body).expect(200);
    expect(
      (await get(teacher, path)).students.find(
        (s: { id: string }) => s.id === pupils[0].id,
      ).text,
    ).toBe('Travail régulier.');
    await put(teacher, '/me/teacher/remarks', {
      ...body,
      subject: 'Latin',
    }).expect(404);
    await put(teacher, '/me/teacher/remarks', {
      ...body,
      remarks: [{ studentId: 'bs1', text: 'x' }],
    }).expect(400);
  });

  it('le parent voit toutes les notes de son enfant, et d’aucun autre', async () => {
    const list = await rows();
    const kid = (await aicha()).studentId;
    const seen = await get(
      parent,
      `/me/parent/children/${kid}/results?trimester=T1`,
    );
    const own = await get(
      await c.token('eleve'),
      '/me/student/results?trimester=T1',
    );
    expect(seen).toMatchObject(own);
    await publish().expect(201);
    const kids = (await get(parent, '/me/parent/children')).map(
      (k: { id: string }) => k.id,
    );
    const other = list.find((row) => !kids.includes(row.studentId))!.studentId;
    await get(parent, `/me/parent/children/${other}/results`, 404);
    expect(await get(parent, `/me/report-cards?studentId=${other}`)).toEqual(
      [],
    );
  });

  it('imprime une classe entière, et signale une classe sans note', async () => {
    const pdf = await c
      .api()
      .get(`/school/report-cards/pdf?${scope()}`)
      .set(c.as(school))
      .expect(200);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
    await get(
      school,
      `/school/report-cards/pdf?${scope().replace('T1', 'T3')}`,
      404,
    );
  });

  it('un élève parti garde son bulletin ; un élève transféré passe dans sa nouvelle classe', async () => {
    const kid = (await aicha()).studentId;
    await dbOf(app)
      .update(students)
      .set({ classId: null })
      .where(eq(students.id, kid));
    expect(await aicha()).toBeDefined();
    await dbOf(app)
      .update(students)
      .set({ classId: '4a' })
      .where(eq(students.id, kid));
    expect(await aicha()).toBeUndefined();
    const moved = await get(
      school,
      `/school/report-cards?${scope().replace('3b', '4a')}`,
    );
    expect(
      moved.rows.find((r: { studentId: string }) => r.studentId === kid)
        .average,
    ).not.toBeNull();
  });
});
