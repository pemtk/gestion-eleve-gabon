import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { addDays, todayIso, type ChildAbsence } from '@sge/shared';
import {
  attendanceRecords,
  orgSubscriptions,
  schoolYears,
  timetableEntries,
} from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

const SCHOOL = 'o2';
const today = todayIso();

/** Essai gratuit, conflits d'horaire, dates et trimestres des notes, motif d'absence donné par un parent. */
describe('Usage quotidien (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;
  let teacher: string;
  let parent: string;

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
  });
  const call = async (
    method: 'get' | 'post' | 'patch' | 'put',
    path: string,
    token: string,
    body: object | undefined,
    status: number,
  ) =>
    (await c.api()[method](path).set(c.as(token)).send(body).expect(status))
      .body;

  it('l’essai ouvre les fonctions de la formule Standard, puis elles se referment avec la formule Essentiel payée', async () => {
    const db = dbOf(app);
    const plan = (trial: boolean) =>
      db
        .update(orgSubscriptions)
        .set({ plan: 'Essentiel', trial, endsOn: addDays(today, 12) })
        .where(eq(orgSubscriptions.orgId, SCHOOL));
    await plan(true);
    expect(
      await call('get', '/school/subscription', school, undefined, 200),
    ).toMatchObject({
      status: 'Essai · 12 j',
      onTrial: true,
      features: { sms: true, stats: true, network: false },
    });
    const invite = (phone: string) =>
      call(
        'post',
        '/school/teachers/invite',
        school,
        { name: 'Rachel Test', phone },
        201,
      );
    expect(await invite('07 55 44 31')).toMatchObject({ smsIncluded: true });
    await plan(false);
    expect(await invite('07 55 44 32')).toMatchObject({
      smsIncluded: false,
      smsSent: false,
      status: 'À activer',
    });
  });

  it('un enseignant, une classe ou une salle déjà pris sont signalés ; l’école peut passer outre', async () => {
    await dbOf(app)
      .delete(timetableEntries)
      .where(eq(timetableEntries.schoolId, SCHOOL));
    const slot = {
      subject: 'Mathématiques',
      teacherId: 't1',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '10:00',
      room: 'Salle 4',
    };
    const add = (classId: string, body: object, status: number) =>
      call(
        'post',
        `/school/classes/${classId}/timetable`,
        school,
        { ...slot, ...body },
        status,
      );
    const [first] = await add('3b', {}, 201);
    const busy = { startTime: '09:00', endTime: '11:00' };
    const conflict = await add('4a', { ...busy, room: null }, 409);
    expect(conflict.code).toBe('TIMETABLE_CONFLICT');
    expect(conflict.message).toContain('a déjà cours en 3ème B (le lundi');
    expect(
      (await add('3b', { ...busy, teacherId: null, room: null }, 409)).message,
    ).toContain('La classe a déjà cours de Mathématiques');
    expect(
      (await add('4a', { ...busy, teacherId: null, room: 'salle 4 ' }, 409))
        .message,
    ).toContain('est déjà prise');
    // À la suite, un autre jour ou en connaissance de cause : accepté.
    await add('4a', { startTime: '10:00', endTime: '11:00' }, 201);
    await add('4a', { dayOfWeek: 2 }, 201);
    await add('4a', { force: true }, 201);
    // Modifier un créneau ne le compare pas à lui-même, mais aux autres.
    const edit = (body: object, status: number) =>
      call('patch', `/school/timetable/${first.id}`, school, body, status);
    await edit({ startTime: '07:00', endTime: '08:00' }, 200);
    await edit({ dayOfWeek: 2, startTime: '08:00', endTime: '09:00' }, 409);
    await edit({ startTime: '12:00' }, 400);
  });

  it('une note porte la date de l’évaluation ; un trimestre à venir est refusé et le dernier trimestre noté s’ouvre', async () => {
    const db = dbOf(app);
    await db
      .update(schoolYears)
      .set({
        terms: [
          { start: addDays(today, -60), end: addDays(today, -1) },
          { start: today, end: addDays(today, 60) },
          { start: addDays(today, 61), end: addDays(today, 120) },
        ] as never,
      })
      .where(
        and(eq(schoolYears.schoolId, SCHOOL), eq(schoolYears.active, true)),
      );
    expect(
      await call('get', '/me/teacher/period', teacher, undefined, 200),
    ).toMatchObject({ trimester: 'T2', open: ['T1', 'T2'] });
    const publish = (body: object, status: number) =>
      call(
        'post',
        '/me/teacher/grades',
        teacher,
        {
          classId: '3b',
          subject: 'Mathématiques',
          trimester: 'T1',
          label: 'Devoir daté',
          coefficient: 1,
          entries: [{ studentId: 's1', value: 14 }],
          ...body,
        },
        status,
      );
    await publish({ trimester: 'T3' }, 400);
    await publish({ heldOn: addDays(today, 1) }, 400);
    await publish({ heldOn: addDays(today, -10) }, 201);
    const results = () =>
      call('get', '/me/parent/children/s1/results', parent, undefined, 200);
    const before = await results();
    expect(before.trimester).toBe('T1'); // le 2ème trimestre commence, sans note
    const notes = before.subjects
      .flatMap((s: { notes: object[] }) => s.notes)
      .filter((n: { label: string }) => n.label === 'Devoir daté');
    expect(notes[0].date).toBe(addDays(today, -10));
    await publish({ trimester: 'T2' }, 201);
    expect((await results()).trimester).toBe('T2');
  });

  it('le parent donne le motif d’une absence, l’école l’accepte ; après cela il ne change plus', async () => {
    const db = dbOf(app);
    await db
      .delete(attendanceRecords)
      .where(eq(attendanceRecords.studentId, 's1'));
    const day = addDays(today, -1);
    await db.insert(attendanceRecords).values(
      ['08:00 – 10:00', '10:00 – 12:00'].map((lesson) => ({
        schoolId: SCHOOL,
        classId: '3b',
        studentId: 's1',
        date: day,
        lesson,
        status: 'A',
      })),
    );
    const path = '/me/parent/children/s1/absences';
    const list = (): Promise<ChildAbsence[]> =>
      call('get', path, parent, undefined, 200);
    expect(await list()).toMatchObject([
      { date: day, status: 'A', justification: null, reason: null },
    ]);
    const explain = (body: object, status: number, date = day) =>
      call('post', `${path}/${date}/reason`, parent, body, status);
    await explain({ reason: 'Autre' }, 400);
    await explain({ reason: 'Maladie' }, 404, addDays(today, -40));
    await explain({ reason: 'Maladie', note: 'Paludisme' }, 201);
    const rows = (
      await call('get', '/school/absences', school, undefined, 200)
    ).filter(
      (r: { studentId: string; date: string }) =>
        r.studentId === 's1' && r.date === day,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      justification: null,
      parentReason: 'Maladie',
      parentNote: 'Paludisme',
    });
    for (const row of rows)
      await call(
        'patch',
        `/school/absences/${row.id}`,
        school,
        { status: 'A', justification: 'Maladie' },
        200,
      );
    expect((await list())[0]!.justification).toBe('Maladie');
    await explain({ reason: 'Transport' }, 409);
    // L'enfant d'un autre parent reste invisible.
    await call(
      'get',
      '/me/parent/children/s9/absences',
      parent,
      undefined,
      404,
    );
  });
});
