import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { attendanceRecords, teachers } from '../src/db/schema.js';
import { DEMO_SCHOOL_ID, SECOND_SCHOOL_ID } from '@sge/shared';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

/**
 * Indicateurs du pilote (`GET /api/school/pilot-metrics`) : adoption enseignants et usage
 * des familles, calculés uniquement sur l'établissement du compte connecté.
 */
describe('Indicateurs du pilote (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  const metrics = (t: string, qs = '') =>
    c.api().get(`/school/pilot-metrics${qs}`).set(c.as(t));

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(() => reset(app));

  it('exige un jeton et refuse les profils autres que l’établissement', async () => {
    await metrics('').expect(401);
    const parent = await c.token('parent');
    await metrics(parent).expect(403);
    const prof = await c.token('enseignant');
    await metrics(prof).expect(403);
  });

  it('retourne la structure A/B avec les effectifs de l’école de démonstration', async () => {
    const t = await c.token('etablissement');
    const { body } = await metrics(t).expect(200);
    expect(body.period.days).toBe(30);
    expect(body.teachers.activatedAccounts).toBeGreaterThan(0);
    expect(body.teachers.classesTotal).toBeGreaterThan(0);
    expect(body.families.students).toBeGreaterThan(0);
    // Christelle Ondo (parent de démonstration) est rattachée à Aïcha.
    expect(body.families.studentsWithLinkedParent).toBeGreaterThanOrEqual(1);
    expect(body.families.linkedRate).toBeGreaterThan(0);
  });

  it('compte un enseignant actif et une classe couverte après un appel du jour', async () => {
    const db = dbOf(app);
    const [{ userId }] = await db
      .select({ userId: teachers.userId })
      .from(teachers)
      .where(eq(teachers.id, 't1'));
    const today = new Date().toISOString().slice(0, 10);
    await db.insert(attendanceRecords).values({
      schoolId: DEMO_SCHOOL_ID,
      classId: '3b',
      studentId: 's1',
      date: today,
      status: 'P',
      takenBy: userId,
    });
    const t = await c.token('etablissement');
    const { body } = await metrics(t).expect(200);
    expect(body.teachers.activeInPeriod).toBeGreaterThanOrEqual(1);
    expect(body.teachers.callDays).toBeGreaterThanOrEqual(1);
    expect(body.teachers.classesCovered).toBeGreaterThanOrEqual(1);
    expect(body.families.students).toBeGreaterThan(0);
  });

  it('ignore les données d’un autre établissement', async () => {
    const other = await createUser(app, {
      id: 'u-dir-autre',
      phone: '07 88 77 66',
      role: 'etablissement',
      schoolId: SECOND_SCHOOL_ID,
    });
    const { body } = await metrics(other).expect(200);
    // La deuxième école n'a ni les élèves ni les enseignants du Lycée Léon Mba.
    expect(body.families.students).toBeLessThan(5);
    expect(body.teachers.activatedAccounts).toBeLessThan(5);
    expect(body.families.studentsWithLinkedParent).toBe(0);
  });

  it('borne le paramètre days sans planter', async () => {
    const t = await c.token('etablissement');
    const { body } = await metrics(t, '?days=abc').expect(200);
    expect(body.period.days).toBe(30);
    const { body: capped } = await metrics(t, '?days=9999').expect(200);
    expect(capped.period.days).toBe(365);
  });
});
