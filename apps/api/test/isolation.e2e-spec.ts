import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import {
  DEMO_PASSWORD,
  DEMO_SCHOOL_ID,
  DEMO_USERS,
  SECOND_SCHOOL_DIRECTOR,
  SECOND_SCHOOL_ID,
  STAFF_REPORT_KINDS,
  todayIso,
} from '@sge/shared';
import { hashPassword } from '../src/auth/password.js';
import { tasks, userScopes, users } from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

/**
 * Cloisonnement entre établissements : deux écoles (Lycée Léon Mba = o2, Collège Émile Gentil = o6) partagent la
 * même base ; aucune ne doit voir ni modifier les données de l'autre, quel que soit l'identifiant demandé.
 */
describe('Isolation entre établissements', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let a: string; // direction du Lycée Léon Mba
  let b: string; // direction du Collège Émile Gentil

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    a = await c.token('etablissement');
    const res = await c
      .api()
      .post('/auth/login')
      .send({
        mode: 'password',
        phone: SECOND_SCHOOL_DIRECTOR.phone,
        password: DEMO_PASSWORD,
      })
      .expect(201);
    b = res.body.accessToken;
  });
  const get = (path: string, t: string) => c.api().get(path).set(c.as(t));
  const post = (path: string, t: string, body?: object) =>
    c.api().post(path).set(c.as(t)).send(body);

  it('chaque direction ne voit que son établissement', async () => {
    expect((await get('/school/profile', a).expect(200)).body.name).toBe(
      'Lycée Léon Mba',
    );
    expect((await get('/school/profile', b).expect(200)).body.name).toBe(
      'Collège Émile Gentil',
    );

    // pastilles de la barre latérale propres à chaque école
    expect((await get('/school/profile', a)).body.badges).toEqual({
      users: 3,
      absences: 1,
      cases: 3,
    });
    expect((await get('/school/profile', b)).body.badges).toEqual({
      users: 0,
      absences: 1,
      cases: 1,
    });

    const studentsA = (await get('/school/students', a).expect(200)).body.map(
      (s: { id: string }) => s.id,
    );
    const studentsB = (await get('/school/students', b).expect(200)).body.map(
      (s: { id: string }) => s.id,
    );
    expect(studentsA).toContain('s1');
    expect(studentsA).not.toContain('bs1');
    expect(studentsB.sort()).toEqual(['bs1', 'bs2']);

    for (const path of [
      'classes',
      'teachers',
      'absences',
      'announcements',
      'link-requests',
      'assignments',
    ]) {
      const ra = (await get(`/school/${path}`, a).expect(200)).body as {
        id: string;
      }[];
      const rb = (await get(`/school/${path}`, b).expect(200)).body as {
        id: string;
      }[];
      const idsA = new Set(ra.map((x) => x.id));
      expect(rb.filter((x) => idsA.has(x.id))).toEqual([]); // aucune ligne commune
    }
    expect(
      (await get('/school/classes', b)).body
        .map((x: { name: string }) => x.name)
        .sort(),
    ).toEqual(['5ème A', '6ème A']);
    expect(
      (await get('/school/referent', b)).body.cases.map(
        (x: { id: string }) => x.id,
      ),
    ).toEqual(['SC-0201']);
    expect(
      (await get('/school/referent', a)).body.cases.map(
        (x: { id: string }) => x.id,
      ),
    ).not.toContain('SC-0201');
  });

  it('une ressource d’une autre école est introuvable (404), en lecture comme en écriture', async () => {
    // B tente d'agir sur des ressources de A
    await post('/school/students/s1/regenerate-code', b).expect(404);
    await post('/school/students/s1/send-code', b).expect(403); // formule Essentiel : refusé avant même de chercher
    const absenceA = (await get('/school/absences', a)).body[0].id;
    const absenceB = (await get('/school/absences', b)).body[0].id;
    const gradeA = (await get('/school/results', a)).body.rows.find(
      (r: { id: string | null }) => r.id,
    ).id;
    await c
      .api()
      .patch(`/school/absences/${absenceA}`)
      .set(c.as(b))
      .send({ status: 'P' })
      .expect(404);
    await post(`/school/results/${gradeA}/correct`, b, {
      value: 1,
      reason: 'tentative',
    }).expect(404);
    await post('/school/teachers/t3/resend', b).expect(404);
    await post('/school/link-requests/r1/accept', b).expect(404);
    await get('/school/cases/SC-0142', b).expect(404);
    await post('/school/cases/SC-0142/acknowledge', b).expect(404);
    // …et A sur celles de B
    await post('/school/students/bs1/regenerate-code', a).expect(404);
    await c
      .api()
      .patch(`/school/absences/${absenceB}`)
      .set(c.as(a))
      .send({ status: 'P' })
      .expect(404);
    await get('/school/cases/SC-0201', a).expect(404);
    await post('/school/cases/SC-0201/acknowledge', a).expect(404);

    // rien n'a bougé
    expect((await get('/school/cases/SC-0142', a)).body.state.step).toBe(1);
    expect((await get('/school/cases/SC-0201', b)).body.state.step).toBe(1);
  });

  it('une classe ne peut pas être utilisée par une autre école', async () => {
    // B tente d'inscrire un élève dans la classe 3ème B de A
    await post('/school/students', b, {
      lastName: 'X',
      firstName: 'Y',
      phone: '07 00 00 00',
      classId: '3b',
    }).expect(404);
    const ok = await post('/school/students', b, {
      lastName: 'Ndong',
      firstName: 'Paul',
      phone: '07 11 22 33',
      classId: 'b6a',
    }).expect(201);
    expect(ok.body.student.schoolId).toBe(SECOND_SCHOOL_ID);
    // l'import CSV de B ne connaît pas les classes de A
    const csv =
      'nom,prénom,téléphone,classe\nMba,Léa,07 11 22 33,3ème B\nMba,Eva,07 11 22 34,6ème A';
    const preview = (
      await post('/school/students/import/preview', b, { csv }).expect(201)
    ).body;
    expect(preview.rows.map((r: { error?: string }) => r.error)).toEqual([
      'Classe inconnue',
      undefined,
    ]);
  });

  it('les emplois du temps sont propres à chaque école', async () => {
    // A crée un créneau récurrent et un créneau daté dans sa classe 3ème B
    const created = await post('/school/classes/3b/timetable', a, {
      subject: 'Mathématiques',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '10:00',
    }).expect(201);
    const entryId = created.body[0].id;
    expect(created.body[0].cancellations).toEqual([]);
    await post('/school/classes/3b/timetable', a, {
      subject: 'Histoire',
      date: '2026-12-23',
      startTime: '14:00',
      endTime: '15:00',
    }).expect(201);

    // B ne peut ni lire la grille de la classe de A, ni toucher à ses créneaux
    await get('/school/classes/3b/timetable', b).expect(404);
    await post('/school/classes/3b/timetable', b, {
      subject: 'X',
      dayOfWeek: 2,
      startTime: '08:00',
      endTime: '09:00',
    }).expect(404);
    await c
      .api()
      .patch(`/school/timetable/${entryId}`)
      .set(c.as(b))
      .send({ subject: 'X' })
      .expect(404);
    await c
      .api()
      .delete(`/school/timetable/${entryId}`)
      .set(c.as(b))
      .expect(404);
    await post(`/school/timetable/${entryId}/cancellations`, b, {
      date: '2026-12-28',
    }).expect(404);

    // la grille de la classe de B reste vide et la sienne ne fuit pas chez A
    expect((await get('/school/classes/b6a/timetable', b)).body).toEqual([]);
    await post('/school/classes/b6a/timetable', b, {
      subject: 'Français',
      dayOfWeek: 3,
      startTime: '09:00',
      endTime: '10:00',
    }).expect(201);
    expect(
      (await get('/school/classes/3b/timetable', a)).body.map(
        (e: { subject: string }) => e.subject,
      ),
    ).not.toContain('Français');

    // annulation d'une occurrence chez A, puis rétablissement
    const cancelled = await post(
      `/school/timetable/${entryId}/cancellations`,
      a,
      { date: '2026-12-28' },
    ).expect(201);
    expect(
      cancelled.body.find((e: { id: string }) => e.id === entryId)
        .cancellations,
    ).toEqual(['2026-12-28']);
    await c
      .api()
      .delete(`/school/timetable/${entryId}/cancellations/2026-12-28`)
      .set(c.as(a))
      .expect(200);

    // validation : fin après début, jour de semaine ou date mais pas les deux
    await post('/school/classes/3b/timetable', a, {
      subject: 'X',
      dayOfWeek: 1,
      startTime: '10:00',
      endTime: '09:00',
    }).expect(400);
    await post('/school/classes/3b/timetable', a, {
      subject: 'X',
      dayOfWeek: 1,
      date: '2026-12-23',
      startTime: '08:00',
      endTime: '09:00',
    }).expect(400);
  });

  it('le nom d’une classe est unique par école, pas sur toute la plateforme', async () => {
    await post('/school/classes', b, {
      level: 'Collège',
      name: '3ème B',
      capacity: 40,
    }).expect(201); // existe déjà chez A : permis
    await post('/school/classes', a, {
      level: 'Collège',
      name: '3ème B',
      capacity: 40,
    }).expect(409); // doublon chez A
  });

  it('chaque école a son propre abonnement', async () => {
    const admin = await c.token('admin');
    // B est en formule Essentiel : l'enseignant a son compte, mais aucun SMS ne part ; A (Standard) l'invite par SMS
    expect(
      (
        await post('/school/teachers/invite', b, {
          name: 'Test B',
          phone: '07 00 00 01',
        }).expect(201)
      ).body,
    ).toMatchObject({ smsIncluded: false, smsSent: false });
    const own = (await get('/school/students', b).expect(200)).body as {
      id: string;
    }[];
    expect(
      (
        await post(`/school/students/${own[0]!.id}/send-code`, b, {}).expect(
          403,
        )
      ).body.code,
    ).toBe('PLAN_REQUIRED');
    await post('/school/teachers/invite', a, {
      name: 'Test A',
      phone: '07 55 44 33',
    }).expect(201);
    expect(
      (await get('/dashboard/ecole', b).expect(200)).body.statsLocked,
    ).toBe(true);
    expect(
      (await get('/dashboard/ecole', a).expect(200)).body.statsLocked,
    ).toBe(false);

    // suspendre B ne bloque pas A
    await c
      .api()
      .put(`/admin/subscriptions/${SECOND_SCHOOL_ID}`)
      .set(c.as(admin))
      .send({
        plan: 'Essentiel',
        period: 'annuelle',
        start: '2026-01-01',
        end: '2026-12-31',
        active: false,
      })
      .expect(200);
    expect(
      (
        await post('/school/classes', b, {
          level: 'Collège',
          name: '4ème Z',
          capacity: 40,
        }).expect(403)
      ).body.code,
    ).toBe('SUBSCRIPTION_SUSPENDED');
    await post('/school/classes', a, {
      level: 'Collège',
      name: '4ème Z',
      capacity: 40,
    }).expect(201);

    // une demande de formule de B n'apparaît que pour B, et l'administrateur la traite par école
    await c
      .api()
      .put(`/admin/subscriptions/${SECOND_SCHOOL_ID}`)
      .set(c.as(admin))
      .send({
        plan: 'Essentiel',
        period: 'annuelle',
        start: '2026-01-01',
        end: '2026-12-31',
        active: true,
      })
      .expect(200);
    await post('/school/subscription/request', b, { plan: 'Réseau' }).expect(
      201,
    );
    expect(
      (await get('/school/subscription', a)).body.requestedPlan,
    ).toBeNull();
    expect((await get('/school/subscription', b)).body.requestedPlan).toBe(
      'Réseau',
    );
    const requests = (await get('/admin/subscriptions', admin)).body.requests;
    expect(requests).toEqual([
      {
        organizationId: SECOND_SCHOOL_ID,
        organization: 'Collège Émile Gentil',
        from: 'Essentiel',
        to: 'Réseau',
      },
    ]);
    await post(
      `/admin/subscriptions/${SECOND_SCHOOL_ID}/request/apply`,
      admin,
    ).expect(201);
    expect((await get('/school/subscription', b)).body.plan).toBe('Réseau');
    expect((await get('/school/subscription', a)).body.plan).toBe('Standard');
    await post(
      `/admin/subscriptions/${DEMO_SCHOOL_ID}/request/apply`,
      admin,
    ).expect(404); // A n'a rien demandé
  });

  it('élèves, classes, enseignants, années et affectations d’une autre école ne se modifient pas', async () => {
    const send = (
      method: 'post' | 'patch' | 'put' | 'delete',
      path: string,
      body?: object,
    ) => c.api()[method](path).set(c.as(b)).send(body);
    const today = todayIso();
    const ownClass = (await get('/school/classes', b)).body[0].id as string;
    const yearA = (await get('/school/years', a)).body[0].id as string;
    const student = { lastName: 'X', firstName: 'Y', phone: '+24107990001' };
    await send('patch', '/school/students/s1', {
      ...student,
      classId: ownClass,
    }).expect(404);
    await send('patch', '/school/students/bs1', {
      ...student,
      classId: '3b',
    }).expect(404);
    await send('post', '/school/students/s1/leave', {
      leftOn: today,
      reason: 'Autre',
    }).expect(404);
    await send('post', '/school/students/s1/return', {
      classId: ownClass,
    }).expect(404);
    await send('patch', '/school/teachers/t1', {
      name: 'X',
      phone: '+24107990002',
    }).expect(404);
    await send('post', '/school/teachers/t1/leave', { leftOn: today }).expect(
      404,
    );
    await send('patch', '/school/classes/3b', {
      name: 'Z',
      level: 'Lycée',
      capacity: 10,
    }).expect(404);
    await send('delete', '/school/classes/3b').expect(404);
    await send('delete', '/school/assignments/a1').expect(404);
    await send('post', `/school/years/${yearA}/activate`).expect(404);
    expect((await get('/school/years', a)).body[0].active).toBe(true);
    expect((await get('/school/years', b)).body[0].active).toBe(true);
  });

  it('tarifs, comptes et encaissements d’une autre école restent invisibles et intouchables', async () => {
    const day = todayIso();
    const send = (
      token: string,
      method: 'get' | 'put' | 'post' | 'delete',
      path: string,
      body?: object,
    ) => c.api()[method](path).set(c.as(token)).send(body);
    const fee = { label: 'Tarif secret', amount: '9000', dueOn: day };
    const feeId = (await send(a, 'post', '/school/fees', fee).expect(201)).body
      .id as string;
    const payment = { amount: '1000', paidOn: day, method: 'Espèces' };
    const account = '/school/fee-accounts/s1';
    const paymentId = (
      await send(a, 'post', `${account}/payments`, payment).expect(201)
    ).body.id as string;

    for (const path of ['/school/fees', '/school/fee-accounts'])
      expect(JSON.stringify((await get(path, b)).body)).not.toContain('secret');
    expect(
      (await get(`/school/fee-payments?month=${day.slice(0, 7)}`, b)).body,
    ).toEqual([]);
    for (const row of (await get('/school/fee-accounts', b)).body)
      expect(row.due).toBe('0.00');
    await send(b, 'put', `/school/fees/${feeId}`, fee).expect(404);
    await send(b, 'delete', `/school/fees/${feeId}`).expect(404);
    await send(b, 'post', '/school/fees', {
      ...fee,
      classIds: ['3b'],
    }).expect(404);
    await send(b, 'get', account).expect(404);
    await send(b, 'post', `${account}/payments`, payment).expect(404);
    await send(b, 'put', `${account}/discount`, {
      feeId,
      amount: '10',
      reason: 'x',
    }).expect(404);
    await send(b, 'get', `/school/fee-payments/${paymentId}/pdf`).expect(404);
    await send(b, 'post', `/school/fee-payments/${paymentId}/cancel`, {
      reason: 'x',
    }).expect(404);
    expect(
      (
        await send(b, 'post', '/school/fee-reminders', {
          studentIds: ['s1'],
        }).expect(201)
      ).body,
    ).toEqual({ reminded: 0, unreachable: 0 });
  });

  it('coefficients, appréciations et bulletins d’une autre école restent invisibles et intouchables', async () => {
    const send = (token: string, method: 'put' | 'post', path: string) =>
      c.api()[method](path).set(c.as(token));
    const { year } = (await get('/school/report-cards?classId=3b', a)).body;
    const period = { year, trimester: 'T1' };
    const scope = `classId=3b&year=${encodeURIComponent(year)}&trimester=T1`;
    await send(a, 'put', '/school/coefficients')
      .send({
        classId: '3b',
        coefficients: [{ subject: 'Matière secrète', coefficient: 9 }],
      })
      .expect(200);
    await send(a, 'post', '/school/report-cards/publish')
      .send({ ...period, classId: '3b' })
      .expect(201);

    expect(
      JSON.stringify((await get('/school/coefficients', b)).body),
    ).not.toContain('Matière secrète');
    for (const path of ['', '/pdf'])
      await c
        .api()
        .get(`/school/report-cards${path}?${scope}`)
        .set(c.as(b))
        .expect(404);
    await send(b, 'put', '/school/coefficients')
      .send({
        classId: '3b',
        coefficients: [{ subject: 'Matière secrète', coefficient: 1 }],
      })
      .expect(404);
    await send(b, 'post', '/school/report-cards/publish')
      .send({ ...period, classId: '3b' })
      .expect(404);
    await send(b, 'put', '/school/report-cards/s1/appreciation')
      .send({ ...period, text: 'x' })
      .expect(404);
  });

  it('les personnes à joindre et le matricule restent propres à chaque école', async () => {
    const create = (token: string, classId: string) =>
      c
        .api()
        .post('/school/students')
        .set(c.as(token))
        .send({
          lastName: 'Contact',
          firstName: 'Isolé',
          classId,
          number: 'MAT-1',
          contacts: [
            { name: 'Parent A', relation: 'Père', phone: '+24107990077' },
          ],
        })
        .expect(201);
    const ownClass = (await get('/school/classes', b)).body[0].id as string;
    const created = (await create(a, '3b')).body.student.id as string;
    const listB = (await get('/school/students', b)).body;
    expect(JSON.stringify(listB)).not.toContain('Parent A');
    // Le même matricule peut exister dans deux écoles.
    await create(b, ownClass);
    await c
      .api()
      .patch(`/school/students/${created}`)
      .set(c.as(b))
      .send({
        lastName: 'X',
        firstName: 'Y',
        classId: ownClass,
        contacts: [],
      })
      .expect(404);
    const row = (await get('/school/students', a)).body.find(
      (s: { id: string }) => s.id === created,
    );
    expect(row.contacts).toHaveLength(1);
  });

  it('le référent vie scolaire est propre à chaque école', async () => {
    expect((await get('/school/referent', a)).body.confidentialEnabled).toBe(
      true,
    );
    expect((await get('/school/referent', b)).body).toMatchObject({
      referent: null,
      confidentialEnabled: false,
    });
    await c
      .api()
      .put('/school/referent')
      .set(c.as(b))
      .send({ userId: DEMO_USERS.etablissement.id, confirmed: true })
      .expect(404); // un compte d'une autre école ne peut pas être désigné
    await c
      .api()
      .put('/school/referent')
      .set(c.as(b))
      .send({ userId: SECOND_SCHOOL_DIRECTOR.id, confirmed: true })
      .expect(200);
    expect((await get('/school/referent', a)).body.referent.name).toBe(
      DEMO_USERS.etablissement.name,
    );
    expect((await get('/school/referent', b)).body.referent.name).toBe(
      SECOND_SCHOOL_DIRECTOR.name,
    );
  });

  it('les profils scolaires (élève, enseignant) restent dans leur établissement', async () => {
    const db = dbOf(app);
    await db.insert(tasks).values({
      id: 'task-b',
      schoolId: SECOND_SCHOOL_ID,
      classId: 'b6a',
      title: 'Tâche du Collège Émile Gentil',
      subject: 'Français',
      type: 'Cours',
      due: new Date('2025-11-14T12:00:00'),
    });
    const eleve = await c.token('eleve'); // élève du Lycée Léon Mba
    const prof = await c.token('enseignant');

    const list = (
      await get('/me/student/tasks', eleve).expect(200)
    ).body.tasks.map((t: { id: string }) => t.id);
    expect(list).not.toContain('task-b');
    await get('/me/student/tasks/task-b', eleve).expect(404);
    await post('/me/student/tasks/task-b/complete', eleve, {
      evaluation: 'ok',
      seconds: 300,
    }).expect(404);
    await get('/me/teacher/tasks/task-b/follow-up', prof).expect(404);
    await post('/me/teacher/tasks/task-b/invalidate/bs1', prof).expect(404);

    // une tâche créée par l'enseignant de A est rattachée à A
    const created = (
      await post('/me/teacher/tasks', prof, {
        classId: '3b',
        subject: 'Maths',
        type: 'Cours',
        title: 'Chapitre 4',
        description: '',
        due: '2025-11-14',
      }).expect(201)
    ).body;
    const [row] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, created.task.id));
    expect(row!.schoolId).toBe(DEMO_SCHOOL_ID);
  });

  it('les messages sont limités à l’établissement ET au profil', async () => {
    const db = dbOf(app);
    // un parent d'une autre école se connecte : il ne voit aucune conversation de A, même en devinant l'identifiant
    await db.insert(users).values({
      id: 'u-parent-b',
      phone: '+24106998877',
      name: 'Parent Gentil',
      initials: 'PB',
      role: 'parent',
      title: 'Parent',
      passwordHash: hashPassword(DEMO_PASSWORD),
      activated: true,
      schoolId: SECOND_SCHOOL_ID,
    });
    const parentB = (
      await c
        .api()
        .post('/auth/login')
        .send({
          mode: 'password',
          phone: '+24106998877',
          password: DEMO_PASSWORD,
        })
        .expect(201)
    ).body.accessToken;
    expect((await get('/threads', parentB).expect(200)).body).toEqual([]);
    const parentA = await c.token('parent');
    const threads = (await get('/threads', parentA).expect(200)).body as {
      id: string;
    }[];
    expect(threads.length).toBeGreaterThan(0);
    for (const t of threads) {
      await get(`/threads/${t.id}/messages`, parentB).expect(404);
      await post(`/threads/${t.id}/messages`, parentB, {
        text: 'intrusion',
        clientId: 'x-1',
      }).expect(404);
      await post(`/threads/${t.id}/read`, parentB, {}).expect(404);
    }
    // le parent de A voit toujours ses fils, sans le message de l'intrus
    for (const t of threads)
      expect(
        (await get(`/threads/${t.id}/messages`, parentA).expect(200)).body.map(
          (m: { text: string }) => m.text,
        ),
      ).not.toContain('intrusion');
  });

  it('les préférences, récompenses et lectures de notifications sont personnelles', async () => {
    const db = dbOf(app);
    await db.insert(users).values({
      id: 'u-parent-2',
      phone: '+24106112233',
      name: 'Autre Parent',
      initials: 'AP',
      role: 'parent',
      title: 'Parent',
      passwordHash: hashPassword(DEMO_PASSWORD),
      activated: true,
      schoolId: DEMO_SCHOOL_ID,
    });
    const other = (
      await c
        .api()
        .post('/auth/login')
        .send({
          mode: 'password',
          phone: '+24106112233',
          password: DEMO_PASSWORD,
        })
        .expect(201)
    ).body.accessToken;
    const parent = await c.token('parent');

    expect((await get('/me/parent/rewards', other)).body.rewards).toEqual([]); // les récompenses du parent démo ne fuient pas
    expect((await get('/me/parent/rewards', parent)).body.rewards).toHaveLength(
      3,
    );

    await c
      .api()
      .put('/me/parent/alert-prefs')
      .set(c.as(other))
      .send([{ id: 'a1', on: false }])
      .expect(200);
    const prefsParent = (await get('/me/parent/alerts', parent)).body.prefs;
    expect(prefsParent.find((p: { id: string }) => p.id === 'a1').on).toBe(
      true,
    ); // inchangé pour l'autre parent

    await post('/notifications/read-all', parent).expect(201);
    expect(
      (await get('/notifications', other)).body.every(
        (n: { read: boolean }) => !n.read,
      ),
    ).toBe(true);
  });

  it('l’agent ne voit que les écoles de son périmètre', async () => {
    const agent = await c.token('agent');
    const db = dbOf(app);
    const names = (await get('/agent/schools', agent).expect(200)).body.map(
      (s: { name: string }) => s.name,
    );
    expect(names).toContain('Collège de Nzeng-Ayong');

    await db
      .delete(userScopes)
      .where(
        and(
          eq(userScopes.userId, DEMO_USERS.agent.id),
          eq(userScopes.orgId, 'o4'),
        ),
      );
    const after = (await get('/agent/schools', agent).expect(200)).body.map(
      (s: { name: string }) => s.name,
    );
    expect(after).not.toContain('Collège de Nzeng-Ayong');
    await get('/agent/schools/o4', agent).expect(404);
    await post('/agent/reports', agent, {
      schoolId: 'o4',
      date: '2026-11-10',
      observations: 'hors périmètre',
    }).expect(404);
    await post('/agent/reports', agent, {
      schoolId: 'o2',
      date: '2026-11-10',
      observations: 'dans le périmètre',
    }).expect(201);
  });

  it('les profils sans établissement ne peuvent pas accéder aux données scolaires', async () => {
    for (const role of ['agent', 'partenaire', 'admin'] as const) {
      await get('/school/students', await c.token(role)).expect(403);
    }
  });
  it('les fichiers d’une école sont introuvables depuis une autre, par lecture comme par lien signé', async () => {
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj');
    const up = (
      await c
        .api()
        .post('/files')
        .set(c.as(a))
        .field('kind', 'attachment')
        .attach('file', pdf, {
          filename: 'a.pdf',
          contentType: 'application/pdf',
        })
        .expect(201)
    ).body as { id: string };
    const annonce = (
      await post('/school/announcements', a, {
        message: 'Circulaire',
        audience: 'school',
        attachmentFileId: up.id,
      }).expect(201)
    ).body;
    expect(
      (await get('/school/announcements', a).expect(200)).body.find(
        (x: { id: string }) => x.id === annonce.id,
      ).attachment.id,
    ).toBe(up.id);
    await c.api().get(`/files/${up.id}`).set(c.as(b)).expect(404);
    await c.api().get(`/files/${up.id}/url`).set(c.as(b)).expect(404);
    expect(
      (await get('/school/announcements', b).expect(200)).body.some(
        (x: { attachment: unknown }) => x.attachment,
      ),
    ).toBe(false);
    // la direction de B ne peut pas non plus rattacher à SON annonce un fichier envoyé par A
    await post('/school/announcements', b, {
      message: 'Copie',
      audience: 'school',
      attachmentFileId: up.id,
    }).expect(400);
    // un fichier envoyé par B porte le school_id de B
    const mine = (
      await c
        .api()
        .post('/files')
        .set(c.as(b))
        .field('kind', 'attachment')
        .attach('file', pdf, {
          filename: 'b.pdf',
          contentType: 'application/pdf',
        })
        .expect(201)
    ).body as { id: string };
    await c.api().get(`/files/${mine.id}`).set(c.as(b)).expect(200);
    await c.api().get(`/files/${mine.id}`).set(c.as(a)).expect(404);
  });

  it('le personnel, ses contrats, ses documents et son organisation restent propres à chaque école', async () => {
    expect((await get('/school/staff', a).expect(200)).body.total).toBe(4);
    expect((await get('/school/staff', b).expect(200)).body.total).toBe(0);
    expect((await get('/school/staff-contracts', b)).body).toEqual([]);
    expect((await get('/school/staff-structure', b)).body).toMatchObject({
      campuses: [],
      departments: [],
      managers: [],
    });
    await get('/school/staff/demo-staff-1', b).expect(404);
    await get('/school/staff/demo-staff-1/contracts', b).expect(404);
    await post('/school/staff/demo-staff-1/archive', b, {
      leftOn: '2026-11-10',
      reason: 'x',
    }).expect(404);
    await post('/school/staff-contracts/demo-contract-4/sign', b, {
      signedOn: '2026-11-10',
    }).expect(404);
    const csv = (await get('/school/staff-export.csv', b).expect(200)).text;
    expect(csv).not.toContain('Moussavou');
    const put = (path: string, token: string, body: object) =>
      c.api().put(path).set(c.as(token)).send(body);
    const bank = {
      kind: 'Mobile Money',
      institution: 'Opérateur',
      holder: 'Claire Moussavou',
      number: '+23670123456',
    };
    await put('/school/staff/demo-staff-1/bank', a, bank).expect(200);
    await get('/school/staff/demo-staff-1/bank', b).expect(404);
    await put('/school/staff/demo-staff-1/bank', b, bank).expect(404);
    await put('/school/staff/demo-staff-1/photo', b, { fileId: null }).expect(
      404,
    );
    // L'import ne reconnaît ni les campus ni les personnes d'une autre école.
    const row = {
      line: 2,
      firstName: 'Claire',
      lastName: 'Moussavou',
      category: 'Administratif',
      jobTitle: 'Comptable',
      number: 'P-0001',
    };
    const site = {
      ...row,
      line: 3,
      firstName: 'Ida',
      number: '',
      campus: 'Annexe',
    };
    const checked = (
      await post('/school/staff-import/check', b, { rows: [row, site] })
    ).body;
    expect(checked.errors).toEqual([
      { line: 3, message: 'Campus inconnu : Annexe' },
    ]);
    expect(
      (await post('/school/staff-import', b, { rows: [row] })).body.created,
    ).toBe(1);
    expect((await get('/school/staff', a).expect(200)).body.total).toBe(4);
  });

  it('les présences, congés et heures de cours restent propres à chaque école', async () => {
    const put = (path: string, token: string, body: object) =>
      c.api().put(path).set(c.as(token)).send(body);
    const date = '2026-03-02';
    const holidays = [{ date, name: 'Fête', yearly: false }];
    await put('/school/holidays', b, { holidays }).expect(200);
    expect((await get('/school/holidays', a).expect(200)).body).toEqual([]);
    expect((await get('/school/holidays', b)).body).toEqual(holidays);
    const mark = { staffId: 'demo-staff-1', status: 'Présent' };
    await put('/school/staff-attendance', b, { date, marks: [mark] }).expect(
      404,
    );
    expect(
      (await get(`/school/staff-attendance/day/${date}`, b).expect(200)).body,
    ).toEqual([]);
    expect((await get('/school/staff-leaves', a)).body).toHaveLength(1);
    expect((await get('/school/staff-leaves', b).expect(200)).body).toEqual([]);
    await get('/school/staff/demo-staff-1/leaves', b).expect(404);
    await post('/school/staff-leaves/demo-leave-1/approve', b, {}).expect(404);
    await post('/school/leave-credits', b, {
      staffId: 'demo-staff-1',
      kind: 'Régularisation',
      days: '1',
    }).expect(404);
    const [room] = (await get('/school/classes', a).expect(200)).body as {
      id: string;
    }[];
    await post(`/school/classes/${room!.id}/timetable`, a, {
      subject: 'Mathématiques',
      teacherId: 't1',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '10:00',
    }).expect(201);
    const mine = (await get('/school/teaching-hours/2026-03', a).expect(200))
      .body as { sessions: { entryId: string; date: string }[] };
    const [course] = mine.sessions;
    expect(course).toBeDefined();
    const theirs = (await get('/school/teaching-hours/2026-03', b).expect(200))
      .body as { sessions: { entryId: string }[] };
    expect(theirs.sessions.map((x) => x.entryId)).not.toContain(
      course!.entryId,
    );
    await put('/school/teaching-sessions', b, {
      entryId: course!.entryId,
      date: course!.date,
      status: 'Dispensé',
    }).expect(404);
    await post('/school/teaching-hours/validate', b, {
      teacherId: 't1',
      month: '2026-03',
    }).expect(404);
  });

  it('la paie, ses rubriques et ses bulletins restent propres à chaque école', async () => {
    const month = todayIso().slice(0, 7);
    const { id } = (
      await post('/school/payroll-periods', a, { month }).expect(201)
    ).body as { id: string };
    const item = (
      await post('/school/pay-items', a, {
        name: 'Transport',
        kind: 'Prime ou indemnité',
        method: 'Montant',
        amount: '5000',
      }).expect(201)
    ).body as { id: string };
    const detail = (await get(`/school/payroll-periods/${id}`, a).expect(200))
      .body as { rows: { id: string }[] };
    const slip = detail.rows[0]!.id;
    expect((await get('/school/payroll-periods', b).expect(200)).body).toEqual(
      [],
    );
    expect((await get('/school/pay-items', b).expect(200)).body).toEqual([]);
    for (const path of [
      `payroll-periods/${id}`,
      `payroll-periods/${id}/pdf`,
      `payslips/${slip}`,
      `payslips/${slip}/pdf`,
    ])
      await get(`/school/${path}`, b).expect(404);
    await post(`/school/payroll-periods/${id}/validate`, b).expect(404);
    await post(`/school/payslips/${slip}/adjustments`, b, {
      label: 'x',
      gain: true,
      amount: '1',
    }).expect(404);
    await c
      .api()
      .delete(`/school/pay-items/${item.id}`)
      .set(c.as(b))
      .expect(404);
    await post('/school/pay-items', b, {
      name: 'x',
      kind: 'Retenue',
      method: 'Montant',
      amount: '1',
      everyone: false,
      people: [{ staffId: 'demo-staff-1' }],
    }).expect(404);
  });

  it('les paiements, avances et prêts restent propres à chaque école', async () => {
    const month = todayIso().slice(0, 7);
    const cash = { paidOn: todayIso(), method: 'Espèces' };
    const terms = { amount: '1000', months: 1, startMonth: month };
    const request = {
      ...terms,
      staffId: 'demo-staff-1',
      kind: 'Avance',
      reason: 'x',
    };
    const { id: loanId } = (await post('/school/loans', a, request).expect(201))
      .body as { id: string };
    const { id } = (
      await post('/school/payroll-periods', a, { month }).expect(201)
    ).body as { id: string };
    for (const step of ['validate', 'close'])
      await post(`/school/payroll-periods/${id}/${step}`, a).expect(201);
    const slip = (
      (await get(`/school/payroll-periods/${id}`, a).expect(200)).body as {
        rows: { id: string }[];
      }
    ).rows[0]!.id;
    const payment = (
      await post(`/school/payslips/${slip}/payments`, a, {
        ...cash,
        amount: '1',
      }).expect(201)
    ).body as { id: string };

    expect((await get('/school/loans', b).expect(200)).body).toEqual([]);
    expect(
      (await get(`/school/salary-payments?month=${month}`, b).expect(200)).body,
    ).toEqual([]);
    await get(`/school/loans/${loanId}`, b).expect(404);
    await post('/school/loans', b, request).expect(404);
    await post(`/school/loans/${loanId}/approve`, b, terms).expect(404);
    await post(`/school/loans/${loanId}/refuse`, b, { reason: 'x' }).expect(
      404,
    );
    await post(`/school/payslips/${slip}/payments`, b, {
      ...cash,
      amount: '1',
    }).expect(404);
    await post(`/school/payroll-periods/${id}/payments`, b, {
      ...cash,
      slipIds: [slip],
    }).expect(404);
    await post(`/school/salary-payments/${payment.id}/cancel`, b, {
      reason: 'x',
    }).expect(404);
    await post(`/school/loans/${loanId}/approve`, a, terms).expect(204);
    await post(`/school/loans/${loanId}/disburse`, a, cash).expect(204);
    const repayment = (
      await post(`/school/loans/${loanId}/repayments`, a, {
        ...cash,
        amount: '1',
      }).expect(201)
    ).body as { id: string };
    await post(`/school/loans/${loanId}/repayments`, b, {
      ...cash,
      amount: '1',
    }).expect(404);
    await post(`/school/loan-repayments/${repayment.id}/cancel`, b, {
      reason: 'x',
    }).expect(404);
  });

  it('« Mon dossier », ses demandes et les rapports restent propres à chaque école', async () => {
    const guard = await c.token('personnel');
    const { id } = (
      await post('/me/staff/changes', guard, { address: 'Ailleurs' }).expect(
        201,
      )
    ).body as { id: string };
    expect((await get('/school/staff-changes', b).expect(200)).body).toEqual(
      [],
    );
    await post(`/school/staff-changes/${id}/decide`, b, {
      accepted: true,
    }).expect(404);
    for (const step of ['open', 'close', 'resend'])
      await post(`/school/staff/demo-staff-3/portal/${step}`, b).expect(404);
    expect(
      (await post('/school/staff-portal/teachers', b).expect(201)).body,
    ).toEqual({ count: 0 });
    const month = todayIso().slice(0, 7);
    for (const kind of STAFF_REPORT_KINDS) {
      const { text } = await get(
        `/school/staff-reports/${kind}?from=${month}&to=${month}`,
        b,
      ).expect(200);
      expect(text).not.toMatch(/Boukandou|Moussavou|Campus principal/);
    }
  });

  it('le recrutement et l’identité restent propres à chaque école', async () => {
    const id = async (path: string, body: object) =>
      ((await post(path, a, body).expect(201)).body as { id: string }).id;
    const opening = await id('/school/job-openings', {
      title: 'Comptable',
      category: 'Administratif',
    });
    const candidate = {
      openingId: opening,
      firstName: 'Awa',
      lastName: 'Zouma',
      email: 'awa@example.com',
      receivedOn: todayIso(),
    };
    const application = await id('/school/job-applications', candidate);
    const plan = { date: todayIso(), time: '09:00' };
    const interview = await id(
      `/school/job-applications/${application}/interviews`,
      plan,
    );
    expect((await get('/school/recruitment', b).expect(200)).body).toEqual({
      openings: [],
      applications: [],
    });
    await get(`/school/job-applications/${application}`, b).expect(404);
    await post('/school/job-applications', b, candidate).expect(404);
    await post(
      `/school/job-applications/${application}/interviews`,
      b,
      plan,
    ).expect(404);
    await post(`/school/job-applications/${application}/decide`, b, {
      status: 'Retenue',
    }).expect(404);
    await post(`/school/job-applications/${application}/hire`, b, {
      jobTitle: 'x',
      category: 'Administratif',
      hiredOn: todayIso(),
    }).expect(404);
    const as = (method: 'put' | 'delete', path: string, body: object = {}) =>
      c.api()[method](path).set(c.as(b)).send(body);
    await as('put', `/school/job-openings/${opening}/state`, {
      closed: true,
    }).expect(404);
    await as('put', `/school/job-interviews/${interview}/result`, {
      rating: 1,
      summary: 'x',
    }).expect(404);
    for (const path of [
      `job-openings/${opening}`,
      `job-applications/${application}`,
      `job-interviews/${interview}`,
    ])
      await as('delete', `/school/${path}`).expect(404);

    await as('put', '/school/branding', { officialName: 'École B' }).expect(
      200,
    );
    expect((await get('/me/branding', a).expect(200)).body).toMatchObject({
      name: 'Lycée Léon Mba',
    });
  });

  it('les accès d’une école ne se voient ni ne se modifient depuis une autre', async () => {
    const { id } = (
      await post('/school/accesses', a, {
        name: 'Comptable A',
        phone: '+24170000001',
        profile: 'Comptable',
        permissions: ['staff.read'],
      }).expect(201)
    ).body as { id: string };
    const seen = (await get('/school/accesses', b).expect(200)).body as {
      id: string;
    }[];
    expect(seen.map((x) => x.id)).not.toContain(id);
    await post(`/school/accesses/${id}/revoke`, b).expect(404);
    await post(`/school/accesses/${id}/resend`, b).expect(404);
  });

  it('les badges d’un élève ne sont jamais visibles depuis un autre établissement', async () => {
    const eleve = await c.token('eleve');
    await get('/me/student/trophies', eleve).expect(200); // attribue « Premier pas » à Aïcha (école A)
    const other = await createUser(app, {
      id: 'u-eleve-b',
      phone: '06000042',
      role: 'eleve',
      schoolId: SECOND_SCHOOL_ID,
    });
    const body = (await get('/me/student/trophies', other).expect(200)).body;
    expect(body).toMatchObject({ points: 0, badges: [], history: [] });
  });
});
