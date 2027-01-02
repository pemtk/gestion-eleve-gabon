import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { addDays, DEMO_PASSWORD, DEMO_USERS, todayIso } from '@sge/shared';
import {
  attendanceRecords,
  evaluations,
  orgSubscriptions,
  timetableEntries,
  users,
} from '../src/db/schema.js';
import { IncidentsService } from '../src/incidents/incidents.service.js';
import { client, createApp, dbOf, reset } from './helpers.js';

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
const SCHOOL = 'o2';
const today = todayIso();

/** Vie courante : corriger, transférer, retirer, garder l'historique ; abonnements et incidents côté administrateur. */
describe('Vie de l’école (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;
  let teacher: string;
  let parent: string;
  let admin: string;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    [school, teacher, parent, admin] = await Promise.all([
      c.token('etablissement'),
      c.token('enseignant'),
      c.token('parent'),
      c.token('admin'),
    ]);
  });
  const call = (
    method: Method,
    path: string,
    token: string,
    body?: string | object,
  ) => c.api()[method](path).set(c.as(token)).send(body);
  const read = async <T>(path: string, token: string) =>
    (await call('get', path, token).expect(200)).body as T;
  const login = (phone: string) =>
    c
      .api()
      .post('/auth/login')
      .send({ mode: 'password', phone, password: DEMO_PASSWORD });

  describe('élèves', () => {
    interface Row {
      id: string;
      className: string;
      phone: string;
      leftOn: string | null;
    }
    const list = (query = '') =>
      read<Row[]>(`/school/students${query}`, school);
    const count = async (id: string) =>
      (
        await read<{ id: string; students: number }[]>(
          '/school/classes',
          school,
        )
      ).find((row) => row.id === id)!.students;
    const ruth = {
      lastName: 'Ondo',
      firstName: 'Aïcha',
      phone: '+24107555001',
    };

    it('se corrigent et changent de classe ; l’effectif suit les élèves réels', async () => {
      const inClass = (await list()).filter((s) => s.className === '3ème B');
      expect(await count('3b')).toBe(inClass.length);
      const before = await count('4a');
      const { body } = await call('patch', '/school/students/s1', school, {
        ...ruth,
        classId: '4a',
      }).expect(200);
      expect(body.transferred).toBe(true);
      expect(await count('3b')).toBe(inClass.length - 1);
      expect(await count('4a')).toBe(before + 1);
      // le numéro est l'identifiant de connexion : le nouveau marche, l'ancien non
      await login(ruth.phone).expect(201);
      await login(DEMO_USERS.eleve.phone).expect(401);
      const taken = DEMO_USERS.parent.phone;
      await call('patch', '/school/students/s1', school, {
        ...ruth,
        phone: taken,
        classId: '4a',
      }).expect(409);
    });

    it('un départ ferme le compte, libère le numéro et garde les notes ; un retour le rouvre', async () => {
      const token = await c.token('eleve');
      const kids = () => read<{ id: string }[]>('/me/parent/children', parent);
      expect((await kids()).map((k) => k.id)).toContain('s1');
      await call('post', '/school/students/s1/leave', school, {
        leftOn: addDays(today, 1),
        reason: 'Déménagement',
      }).expect(400);
      await call('post', '/school/students/s1/leave', school, {
        leftOn: today,
        reason: 'Déménagement',
      }).expect(201);
      expect((await list()).map((s) => s.id)).not.toContain('s1');
      expect((await list('?left=1'))[0]).toMatchObject({
        id: 's1',
        className: '3ème B',
        leftOn: today,
      });
      await login(DEMO_USERS.eleve.phone).expect(401);
      expect(
        (await read<{ className: null }>('/me/student/home', token)).className,
      ).toBeNull();
      expect((await kids()).map((k) => k.id)).not.toContain('s1');
      // ses notes restent dans les résultats de la classe
      const { rows } = await read<{ rows: { student: string }[] }>(
        '/school/results',
        school,
      );
      expect(rows.map((r) => r.student)).toContain('Aïcha Ondo');
      await call('post', '/school/students/s1/regenerate-code', school).expect(
        409,
      );
      await call('post', '/school/students/s1/return', school, {
        classId: '4a',
      }).expect(201);
      await login(DEMO_USERS.eleve.phone).expect(201);
      expect((await kids()).map((k) => k.id)).toContain('s1');
    });
  });

  it('une classe se renomme ; elle ne se supprime que si elle n’a jamais servi', async () => {
    const input = { name: '3ème B bis', level: 'Collège', capacity: 45 };
    await call('patch', '/school/classes/3b', school, input).expect(200);
    await call('patch', '/school/classes/3b', school, {
      ...input,
      name: '4ème A',
    }).expect(409);
    await call('delete', '/school/classes/3b', school).expect(409);
    const { body } = await call('post', '/school/classes', school, {
      ...input,
      name: 'Erreur de saisie',
    }).expect(201);
    await call('delete', `/school/classes/${body.id}`, school).expect(200);
  });

  it('un enseignant parti n’a plus de classe ni de compte, ses tâches restent', async () => {
    await call('patch', '/school/teachers/t1', school, {
      name: 'Serge Ndong Obame',
      phone: DEMO_USERS.enseignant.phone,
    }).expect(200);
    await call('post', '/school/teachers/t1/leave', school, {
      leftOn: today,
    }).expect(201);
    const names = (
      await read<{ id: string }[]>('/school/teachers', school)
    ).map((t) => t.id);
    expect(names).not.toContain('t1');
    await login(DEMO_USERS.enseignant.phone).expect(401);
    const student = await c.token('eleve');
    const { tasks } = await read<{ tasks: unknown[] }>(
      '/me/student/tasks',
      student,
    );
    expect(tasks.length).toBeGreaterThan(0);
    // le numéro est libre : la même personne peut être réinvitée
    await call('post', '/school/teachers/invite', school, {
      name: 'Serge Ndong',
      phone: DEMO_USERS.enseignant.phone,
    }).expect(201);
  });

  it('une nouvelle année n’efface pas la précédente : les notes se relisent par année', async () => {
    interface Year {
      id: string;
      label: string;
      active: boolean;
    }
    interface Results {
      year: string;
      years: string[];
      evaluations: { label: string }[];
    }
    const [old] = await read<Year[]>('/school/years', school);
    const next = {
      label: '2027–2028',
      start: '2027-09-06',
      end: '2028-06-30',
      terms: [
        { name: 'T1', start: '2027-09-06', end: '2027-12-17', coefficient: 1 },
      ],
    };
    const { body } = await call('put', '/school/years', school, next).expect(
      200,
    );
    await call('put', '/school/years', school, next).expect(409);
    await call('post', `/school/years/${body.id}/activate`, school).expect(201);
    const years = await read<Year[]>('/school/years', school);
    expect(years.map((y) => [y.label, y.active])).toEqual([
      ['2027–2028', true],
      [old!.label, false],
    ]);
    const now = await read<Results>('/school/results', school);
    expect(now).toMatchObject({ year: '2027–2028', evaluations: [] });
    const past = await read<Results>(
      `/school/results?year=${encodeURIComponent(old!.label)}`,
      school,
    );
    expect(past.evaluations.length).toBeGreaterThan(0);
    // la même évaluation peut exister dans la nouvelle année
    const grade = {
      classId: '3b',
      subject: 'Mathématiques',
      trimester: 'T1',
      label: past.evaluations[0]!.label,
      coefficient: 1,
      entries: [{ studentId: 's1', value: 9 }],
    };
    await call('post', '/me/teacher/grades', teacher, grade).expect(201);
    expect(
      await dbOf(app)
        .select()
        .from(evaluations)
        .where(eq(evaluations.year, '2027–2028')),
    ).toHaveLength(1);
  });

  describe('appel', () => {
    const roll = (body: object) =>
      call('post', '/me/teacher/attendance', teacher, {
        classId: '3b',
        date: today,
        ...body,
      });

    it('se fait par cours, et jamais pour un jour à venir', async () => {
      const db = dbOf(app);
      await db
        .delete(attendanceRecords)
        .where(eq(attendanceRecords.classId, '3b'));
      await db
        .delete(timetableEntries)
        .where(eq(timetableEntries.classId, '3b'));
      const lessons = () =>
        read<{ lesson: string; done: boolean }[]>(
          '/me/teacher/attendance/lessons?classId=3b',
          teacher,
        );
      // sans emploi du temps : un appel par matière
      expect(await lessons()).toEqual([
        { lesson: 'Mathématiques', subject: 'Mathématiques', done: false },
      ]);
      const slot = (
        id: string,
        startTime: string,
        endTime: string,
        t = 't1',
      ) => ({
        id,
        schoolId: SCHOOL,
        classId: '3b',
        subject: 'Mathématiques',
        teacherId: t,
        date: today,
        startTime,
        endTime,
      });
      await db
        .insert(timetableEntries)
        .values([
          slot('l1', '08:00', '09:00'),
          slot('l2', '10:00', '11:00'),
          slot('l3', '11:00', '12:00', 't2'),
        ]);
      await roll({
        lesson: '08:00 – 09:00',
        entries: [{ studentId: 's1', status: 'A' }],
      }).expect(201);
      await roll({
        lesson: '10:00 – 11:00',
        entries: [{ studentId: 's1', status: 'P' }],
      }).expect(201);
      expect((await lessons()).map((l) => [l.lesson, l.done])).toEqual([
        ['08:00 – 09:00', true],
        ['10:00 – 11:00', true],
      ]);
      const first = await read<{ studentId: string; status: string }[]>(
        `/me/teacher/attendance?classId=3b&lesson=${encodeURIComponent('08:00 – 09:00')}`,
        teacher,
      );
      expect(first.find((s) => s.studentId === 's1')!.status).toBe('A');
      await roll({
        date: addDays(today, 1),
        entries: [{ studentId: 's1', status: 'A' }],
      }).expect(400);
    });

    it('les absences se filtrent par date ; une correction prévient les parents', async () => {
      await roll({ entries: [{ studentId: 's1', status: 'A' }] }).expect(201);
      const absences = await read<
        { id: string; date: string; studentId: string }[]
      >(`/school/absences?from=${today}&to=${today}`, school);
      expect(absences.map((a) => a.studentId)).toEqual(['s1']);
      const fix = { status: 'P', justification: null };
      const path = `/school/absences/${absences[0]!.id}`;
      const { body } = await call('patch', path, school, fix).expect(200);
      expect(body.parentsNotified).toBe(1);
      const again = await call('patch', path, school, fix).expect(200);
      expect(again.body.parentsNotified).toBe(0);
      const notices = await read<{ text: string }[]>('/notifications', parent);
      expect(
        notices.some((n) => /corrigé l’appel.*noté présent/.test(n.text)),
      ).toBe(true);
    });
  });

  it('une tâche publiée se corrige ; elle ne se supprime que si personne ne l’a commencée', async () => {
    const create = async () =>
      (
        await call('post', '/me/teacher/tasks', teacher, {
          classId: '3b',
          subject: 'Mathématiques',
          type: 'Exercice',
          title: 'Fractions',
          due: addDays(today, 2),
        }).expect(201)
      ).body.task.id as string;
    const id = await create();
    await call('patch', `/me/teacher/tasks/${id}`, teacher, {
      title: 'Fractions simples',
      description: 'Page 12',
      due: addDays(today, 5),
    }).expect(200);
    const { task } = await read<{ task: object }>(
      `/me/teacher/tasks/${id}/follow-up`,
      teacher,
    );
    expect(task).toMatchObject({
      title: 'Fractions simples',
      description: 'Page 12',
      dueOn: addDays(today, 5),
    });
    await call(
      'post',
      `/me/student/tasks/${id}/complete`,
      await c.token('eleve'),
      {
        evaluation: 'ok',
        seconds: 300,
      },
    ).expect(201);
    await call('delete', `/me/teacher/tasks/${id}`, teacher).expect(409);
    await call('delete', `/me/teacher/tasks/${await create()}`, teacher).expect(
      200,
    );
    await call('delete', '/me/teacher/tasks/k2', teacher).expect(404); // tâche d'un collègue
  });

  it('une récompense se supprime, seulement par le parent qui l’a créée', async () => {
    const { body } = await call('post', '/me/parent/rewards', parent, {
      label: 'Cinéma',
      threshold: 900,
    }).expect(201);
    await call('delete', '/me/parent/rewards/inconnue', parent).expect(404);
    await call('delete', `/me/parent/rewards/${body.id}`, parent).expect(200);
  });

  it('école suspendue ou essai terminé : les enseignants consultent mais ne publient plus', async () => {
    await dbOf(app)
      .update(orgSubscriptions)
      .set({ trial: true, endsOn: addDays(today, -1) })
      .where(eq(orgSubscriptions.orgId, SCHOOL));
    await read('/me/teacher/classes', teacher);
    const publish: [string, object][] = [
      [
        'tasks',
        {
          classId: '3b',
          subject: 'Mathématiques',
          type: 'Cours',
          title: 'X',
          due: today,
        },
      ],
      ['attendance', { classId: '3b', date: today, entries: [] }],
      ['announcements', { classId: '3b', message: 'Bonjour' }],
    ];
    for (const [path, body] of publish)
      await call('post', `/me/teacher/${path}`, teacher, body).expect(403);
    const sub = await read<object>('/school/subscription', school);
    expect(sub).toMatchObject({ suspended: true, status: 'Essai terminé' });
  });

  describe('administration', () => {
    const payment = {
      amount: 250_000,
      method: 'Mobile Money',
      paidOn: today,
      coversFrom: today,
      coversTo: addDays(today, 364),
    };
    interface Row {
      id: string;
      status: string;
      endsOn: string | null;
      suspended: boolean;
    }
    const org = async (id: string) =>
      (await read<{ rows: Row[] }>('/admin/subscriptions', admin)).rows.find(
        (row) => row.id === id,
      )!;

    it('une nouvelle école a 30 jours d’essai ; un paiement fixe la période couverte', async () => {
      const { body } = await call('post', '/admin/organizations', admin, {
        type: 'École',
        name: 'École Test',
      }).expect(201);
      expect(body.status).toBe('Essai · 30 j');
      expect((await org(body.id)).endsOn).toBe(addDays(today, 30));
      const path = `/admin/subscriptions/${body.id}/payments`;
      const paid = (await call('post', path, admin, payment).expect(201)).body;
      expect(await org(body.id)).toMatchObject({
        status: 'Actif',
        endsOn: payment.coversTo,
      });
      expect(
        (await read<{ payments: object[] }>(path, admin)).payments,
      ).toHaveLength(1);
      await call('post', path, school, payment).expect(403);
      await call('delete', `${path}/${paid.id}`, admin).expect(200);
      expect(await org(body.id)).toMatchObject({ status: 'À renouveler' });
    });

    it('renomme une organisation et désactive puis réactive un agent', async () => {
      await call('patch', '/admin/organizations/o2', admin, {
        name: 'Lycée National',
        country: 'GA',
        province: 'Estuaire',
        level: 'Lycée',
      }).expect(200);
      expect(
        (await read<{ name: string }>('/school/profile', school)).name,
      ).toBe('Lycée National');
      const phone = DEMO_USERS.agent.phone;
      const agent = (
        await read<{ id: number; name: string; status: string }[]>(
          '/admin/users',
          admin,
        )
      ).find((u) => u.name === DEMO_USERS.agent.name)!;
      const path = `/admin/users/${agent.id}/disabled`;
      const session = (await login(phone).expect(201)).body;
      await call('put', path, admin, { disabled: true }).expect(200);
      await login(phone).expect(401);
      await c
        .api()
        .post('/auth/refresh')
        .send({ refreshToken: session.refreshToken })
        .expect(401);
      await call('put', path, admin, { disabled: false }).expect(200);
      await login(phone).expect(201);
      const [row] = await dbOf(app)
        .select()
        .from(users)
        .where(eq(users.id, DEMO_USERS.agent.id));
      expect(row!.disabledAt).toBeNull();
    });

    it('un incident s’ouvre à la panne, se compte et se ferme au retour à la normale', async () => {
      const incidents = app.get(IncidentsService);
      const sms = async () =>
        (
          await read<{ key: string; status: string; meta: string }[]>(
            '/admin/incidents',
            admin,
          )
        ).filter((i) => i.key === 'sms');
      await incidents.report('sms');
      await incidents.report('sms');
      const [open, ...others] = await sms();
      expect(others).toEqual([]);
      expect(open!.status).toBe('En cours');
      expect(open!.meta).toMatch(/^2 échecs/);
      await incidents.resolve('sms');
      expect((await sms())[0]!.status).toBe('Résolu');
    });
  });

  it('la santé du serveur vérifie la base de données', async () => {
    const { body } = await c.api().get('/health').expect(200);
    expect(body).toMatchObject({ status: 'ok', database: 'ok' });
  });
});
