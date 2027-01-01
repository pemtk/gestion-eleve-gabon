import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import {
  addDays,
  DEFAULT_LEAVE_SETTINGS,
  DEMO_SCHOOL_ID,
  todayIso,
  type MemberLeaves,
  type StaffAttendanceRow,
  type StaffAttendanceSummary,
  type StaffLeave,
  type TeachingHours,
} from '@sge/shared';
import {
  auditLog,
  classes,
  schoolAccess,
  timetableEntries,
} from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const [ONE, TWO] = ['demo-staff-1', 'demo-staff-2'];
const DAY = '2026-03-02'; // un lundi
const MONTH = '2026-03';

/** Présences du personnel, congés et heures de cours validées. */
describe('Présences, congés et heures (PostgreSQL)', () => {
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
    method: 'get' | 'post' | 'put',
    path: string,
    body?: object,
    token = a,
  ) => c.api()[method](`/school/${path}`).set(c.as(token)).send(body);
  const limited = async (permissions: string[], campusId?: string) => {
    const id = `u-${permissions.join('-')}`;
    const token = await createUser(app, {
      id,
      phone: `0600${String(1000 + ++phones)}`,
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

  describe('présences', () => {
    const save = (marks: object[], date = DAY, token = a) =>
      call('put', 'staff-attendance', { date, marks }, token);
    const sheet = async (token = a) =>
      (await call('get', `staff-attendance/day/${DAY}`, undefined, token))
        .body as StaffAttendanceRow[];

    it('pointe, corrige et efface, puis fait le bilan du mois', async () => {
      expect((await sheet()).every((row) => row.status === null)).toBe(true);
      await save([
        { staffId: ONE, status: 'Retard', minutes: 25 },
        { staffId: TWO, status: 'Absent' },
      ]).expect(200);
      await save([{ staffId: TWO, status: 'Présent' }]).expect(200);
      await save([{ staffId: TWO, status: 'Absent' }], '2026-03-03').expect(
        200,
      );
      const summary = (await call('get', `staff-attendance/month/${MONTH}`))
        .body as StaffAttendanceSummary[];
      expect(summary.find((x) => x.staffId === ONE)).toMatchObject({
        late: 1,
        lostMinutes: 25,
        absent: 0,
      });
      expect(summary.find((x) => x.staffId === TWO)).toMatchObject({
        present: 1,
        absent: 1,
        unjustified: 1,
      });
      await save([{ staffId: ONE, status: null }]).expect(200);
      expect((await sheet()).find((x) => x.staffId === ONE)?.status).toBeNull();
    });

    it('refuse un jour à venir, un retard sans durée et une personne d’un autre campus', async () => {
      const mark = { staffId: ONE, status: 'Présent' };
      await save([mark], addDays(todayIso(), 1)).expect(400);
      await save([{ staffId: ONE, status: 'Retard' }]).expect(400);
      await save([mark, mark]).expect(400);
      await call('get', 'staff-attendance/day/hier').expect(400);
      const campus = await limited(
        ['staff.read', 'attendance.write'],
        'demo-campus-2',
      );
      expect((await sheet(campus)).map((x) => x.staffId)).toEqual([
        'demo-staff-4',
      ]);
      await save(
        [{ staffId: 'demo-staff-4', status: 'Absent' }, mark],
        DAY,
        campus,
      ).expect(404);
      // rien n'est enregistré si une ligne est refusée
      expect((await sheet()).every((row) => row.status === null)).toBe(true);
    });
  });

  describe('congés', () => {
    const today = todayIso();
    const request = (staffId: string, body: object = {}, token = a) =>
      call(
        'post',
        `staff/${staffId}/leaves`,
        {
          type: 'Congé annuel',
          startDate: today,
          endDate: addDays(today, 6),
          ...body,
        },
        token,
      );
    const leavesOf = async (staffId: string) =>
      (await call('get', `staff/${staffId}/leaves`).expect(200))
        .body as MemberLeaves;
    const step = (id: string, action: string, note = '', token = a) =>
      call('post', `staff-leaves/${id}/${action}`, { note }, token);

    it('suit une demande jusqu’au solde, et le rend si le congé est annulé', async () => {
      await call('post', 'leave-credits', {
        staffId: TWO,
        kind: 'Droits acquis',
        days: '10.5',
      }).expect(201);
      const { id } = (await request(TWO).expect(201)).body as { id: string };
      expect((await leavesOf(TWO)).leaves[0]).toMatchObject({
        days: 6, // une semaine, dimanche non décompté
        status: 'Demandé',
      });
      expect((await leavesOf(TWO)).balance.remaining).toBe(10.5);
      await step(id, 'review').expect(201);
      await step(id, 'approve').expect(201);
      await step(id, 'approve').expect(409);
      expect((await leavesOf(TWO)).balance).toMatchObject({
        acquired: 10.5,
        taken: 6,
        remaining: 4.5,
      });
      // la liste du personnel et la feuille du jour le montrent en congé
      const list = (await call('get', 'staff?status=En%20cong%C3%A9')).body;
      expect(list.rows.map((x: { id: string }) => x.id)).toEqual([TWO]);
      const sheet = (await call('get', `staff-attendance/day/${today}`))
        .body as StaffAttendanceRow[];
      expect(sheet.filter((x) => x.onLeave).map((x) => x.staffId)).toEqual([
        TWO,
      ]);
      await step(id, 'cancel').expect(400);
      await step(id, 'cancel', 'Retour anticipé').expect(201);
      expect((await leavesOf(TWO)).balance.remaining).toBe(10.5);
    });

    it('refuse les dates qui se chevauchent, même demandées en même temps', async () => {
      const both = await Promise.all([request(TWO), request(TWO)]);
      expect(both.map((x) => x.status).sort()).toEqual([201, 409]);
      await request(TWO, { type: 'Inventé' }).expect(400);
      await request(TWO, { endDate: addDays(today, -1) }).expect(400);
    });

    it('respecte les règles de l’école : vérification, types et jours travaillés', async () => {
      await call('put', 'leave-settings', {
        ...DEFAULT_LEAVE_SETTINGS,
        types: [{ name: 'Formation', deducts: false }],
        workingDays: [1, 2, 3, 4, 5],
        reviewRequired: true,
      }).expect(200);
      await request(TWO).expect(400);
      const { id } = (await request(TWO, { type: 'Formation' }).expect(201))
        .body as { id: string };
      expect((await leavesOf(TWO)).leaves[0]).toMatchObject({
        days: 5,
        deducts: false,
      });
      await step(id, 'approve').expect(409);
      await step(id, 'refuse').expect(400);
      await step(id, 'review').expect(201);
      await step(id, 'approve').expect(201);
      expect((await leavesOf(TWO)).balance.remaining).toBe(0);
    });

    it('ne décompte pas les jours fériés et recalcule les congés en cours', async () => {
      await call('put', 'leave-settings', {
        ...DEFAULT_LEAVE_SETTINGS,
        workingDays: [1, 2, 3, 4, 5, 6, 7],
      }).expect(200);
      const save = (dates: string[], token = a) =>
        call(
          'put',
          'holidays',
          {
            holidays: dates.map((date) => ({
              date,
              name: 'Fête',
              yearly: true,
            })),
          },
          token,
        );
      const days = async () => (await leavesOf(TWO)).leaves[0]!.days;
      await save([addDays(today, 1)]).expect(200);
      await request(TWO).expect(201);
      expect(await days()).toBe(6);
      // un jour férié annoncé en cours de route est rendu, un jour retiré est repris
      const added = await save([addDays(today, 1), addDays(today, 3)]);
      expect(added.body.adjusted).toBeGreaterThanOrEqual(1);
      expect(await days()).toBe(5);
      expect((await call('get', `staff/${TWO}`)).body.events[0]).toMatchObject({
        label: 'Jours de congé recalculés',
        to: '5',
      });
      await save([]).expect(200);
      expect(await days()).toBe(7);
      expect((await save([])).body).toEqual({ adjusted: 0 });

      const assistant = await limited(['staff.read', 'leave.request']);
      await save([], assistant).expect(403);
      await call('get', 'holidays', undefined, assistant).expect(200);
    });

    it('sépare la demande de l’approbation et crédite tout le personnel visible', async () => {
      const assistant = await limited(['staff.read', 'leave.request']);
      await step('demo-leave-1', 'review', '', assistant).expect(201);
      await step('demo-leave-1', 'approve', '', assistant).expect(403);
      const credit = { kind: 'Droits acquis', days: '2.5' };
      await call('post', 'leave-credits', credit, assistant).expect(403);
      const campus = await limited(
        ['staff.read', 'leave.request', 'leave.approve'],
        'demo-campus-2',
      );
      expect(
        (await call('get', 'staff-leaves', undefined, campus)).body,
      ).toEqual([]);
      await step('demo-leave-1', 'approve', '', campus).expect(404);
      expect(
        (await call('post', 'leave-credits', credit, campus).expect(201)).body,
      ).toEqual({ count: 1 });
      expect(
        (await call('post', 'leave-credits', credit).expect(201)).body,
      ).toEqual({ count: 4 });
      const all = (await call('get', 'staff-leaves')).body as StaffLeave[];
      expect(all[0]).toMatchObject({ status: 'Vérifié', remaining: 14.5 });
    });
  });

  describe('heures de cours', () => {
    const hours = async () =>
      (await call('get', `teaching-hours/${MONTH}`).expect(200))
        .body as TeachingHours;
    const rowOf = async (teacherId: string) =>
      (await hours()).rows.find((row) => row.teacherId === teacherId);
    const record = (body: object) => call('put', 'teaching-sessions', body);
    const month = { teacherId: 't1', month: MONTH };

    beforeEach(async () => {
      const db = dbOf(app);
      const [room] = await db
        .select()
        .from(classes)
        .where(eq(classes.schoolId, DEMO_SCHOOL_ID));
      await db.insert(timetableEntries).values({
        id: 'cours',
        schoolId: DEMO_SCHOOL_ID,
        classId: room!.id,
        subject: 'Mathématiques',
        teacherId: 't1',
        dayOfWeek: 1,
        date: null,
        startTime: '08:00',
        endTime: '10:00',
      });
    });

    it('n’attend pas les cours de la semaine un jour férié', async () => {
      await call('put', 'holidays', {
        holidays: [{ date: DAY, name: 'Fête', yearly: false }],
      }).expect(200);
      expect(await rowOf('t1')).toMatchObject({ planned: 480 });
      await call('post', 'teaching-hours/record-all', month).expect(201);
      expect((await hours()).sessions.map((x) => x.date)).not.toContain(DAY);
    });

    it('valide les heures données, remplacements compris, et les fige', async () => {
      expect(await rowOf('t1')).toMatchObject({
        planned: 600, // cinq lundis de deux heures
        done: 0,
        toRecord: 5,
      });
      await call('post', 'teaching-hours/validate', month).expect(409);
      const course = { entryId: 'cours', date: DAY };
      await record({
        ...course,
        status: 'Remplacé',
        substituteId: 't1',
      }).expect(400);
      await record({
        ...course,
        status: 'Remplacé',
        substituteId: 't2',
      }).expect(200);
      await record({
        entryId: 'cours',
        date: '2026-03-09',
        status: 'Annulé',
      }).expect(200);
      await record({
        entryId: 'cours',
        date: '2026-03-10',
        status: 'Dispensé',
      }).expect(404);
      expect(
        (await call('post', 'teaching-hours/record-all', month).expect(201))
          .body,
      ).toEqual({ count: 3 });
      expect(
        (await call('post', 'teaching-hours/validate', month).expect(201)).body,
      ).toEqual({ count: 3 });
      expect(await rowOf('t1')).toMatchObject({ done: 360, validated: 360 });
      expect(await rowOf('t2')).toMatchObject({ done: 120, validated: 0 });

      // supprimer le créneau ne change pas les heures validées, qui ne se modifient plus
      await dbOf(app).delete(timetableEntries);
      expect(await rowOf('t1')).toMatchObject({ validated: 360 });
      const locked = { entryId: 'cours', date: '2026-03-16' };
      await record({ ...locked, status: 'Annulé' }).expect(409);
      await record({ ...locked, status: null }).expect(409);
      await call('post', 'teaching-hours/reopen', month).expect(400);
      const reopen = { ...month, reason: 'Erreur de pointage' };
      await call('post', 'teaching-hours/reopen', reopen).expect(201);
      await call('post', 'teaching-hours/reopen', reopen).expect(409);
      await record({ ...locked, status: 'Annulé' }).expect(200);
      expect(await rowOf('t1')).toMatchObject({ done: 240, validated: 0 });
      const [trace] = await dbOf(app)
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, 'staff.hours.reopen'),
            eq(auditLog.outcome, 'ok'),
          ),
        );
      expect(trace?.details).toEqual({ reason: 'Erreur de pointage' });
    });

    it('un cours à venir ne se valide pas, et seul le droit « heures » y donne accès', async () => {
      const next = addDays(todayIso(), 60);
      await dbOf(app)
        .update(timetableEntries)
        .set({ dayOfWeek: null, date: next });
      const course = { entryId: 'cours', date: next };
      await record({ ...course, status: 'Dispensé' }).expect(400);
      await record({ ...course, status: 'Reporté' }).expect(400);
      await record({
        ...course,
        status: 'Reporté',
        heldOn: addDays(next, 1),
      }).expect(200);
      await call('post', 'teaching-hours/validate', {
        teacherId: 't1',
        month: next.slice(0, 7),
      }).expect(409);
      const path = `teaching-hours/${MONTH}`;
      await call('get', path, undefined, await limited(['staff.read'])).expect(
        403,
      );
      await call(
        'get',
        path,
        undefined,
        await limited(['hours.validate']),
      ).expect(200);
    });
  });
});
