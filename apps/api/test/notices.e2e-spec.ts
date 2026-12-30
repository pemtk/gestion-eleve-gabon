import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  notifications,
  rewards,
  studentParents,
  students,
} from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

/** Ce que les écrans promettent (« les parents sont prévenus ») doit réellement arriver. */
describe('Annonces reçues et notifications promises', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let [eleve, parent, prof, ecole] = ['', '', '', ''];
  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  beforeEach(async () => {
    await reset(app);
    [eleve, parent, prof, ecole] = await Promise.all(
      (['eleve', 'parent', 'enseignant', 'etablissement'] as const).map((r) =>
        c.token(r),
      ),
    );
  });
  afterAll(() => app.close());

  const get = async (path: string, token: string) =>
    (await c.api().get(path).set(c.as(token)).expect(200)).body;
  const post = (path: string, token: string, body: object = {}) =>
    c.api().post(path).set(c.as(token)).send(body);
  const texts = async (token: string, kind: string) =>
    ((await get('/notifications', token)) as { kind: string; text: string }[])
      .filter((n) => n.kind === kind)
      .map((n) => n.text);
  const received = async (token: string) =>
    ((await get('/me/announcements', token)) as { message: string }[]).map(
      (a) => a.message,
    );
  /** Élève d'une autre classe (4ème A) avec son propre compte. */
  const otherClass = async () => {
    const token = await createUser(app, {
      id: 'u-brice',
      phone: '+24107123999',
      role: 'eleve',
      schoolId: 'o2',
    });
    await dbOf(app)
      .update(students)
      .set({ userId: 'u-brice' })
      .where(eq(students.id, 's2'));
    return token;
  };

  it('l’annonce d’un enseignant arrive aux élèves et parents de sa classe seulement', async () => {
    const autre = await otherClass();
    const sent = await post('/me/teacher/announcements', prof, {
      classId: '3b',
      message: 'Contrôle vendredi.',
    }).expect(201);
    expect(sent.body.recipients).toMatchObject({ students: 8, parents: 1 });
    expect(sent.body.unreached).toEqual({ students: 0, parents: 3 });
    for (const t of [eleve, parent]) {
      expect(await received(t)).toContain('Contrôle vendredi.');
      expect((await texts(t, 'announcement'))[0]).toContain(
        'Contrôle vendredi.',
      );
    }
    expect(await received(autre)).not.toContain('Contrôle vendredi.');
    expect(await texts(autre, 'announcement')).toEqual([]);
  });

  it('une annonce de l’école respecte son audience', async () => {
    const announce = (message: string, audience: string, target?: string) =>
      post('/school/announcements', ecole, { message, audience, target });
    const autre = await otherClass();
    await announce('Pour tous', 'school').expect(201);
    await announce('Aux enseignants', 'teachers').expect(201);
    await announce('Aux parents', 'parents').expect(201);
    await announce('À la 4ème A', 'class', '4ème A').expect(201);
    await announce('Au lycée', 'level', 'Lycée').expect(201);
    await announce('Classe inconnue', 'class', '9ème Z').expect(404);
    await announce('Sans niveau', 'level').expect(400);
    const mine = [
      'Pour tous',
      'Aux enseignants',
      'Aux parents',
      'À la 4ème A',
      'Au lycée',
    ];
    const seen = async (t: string) =>
      (await received(t)).filter((m) => mine.includes(m)).sort();
    expect(await seen(eleve)).toEqual(['Pour tous']);
    expect(await seen(autre)).toEqual(['Pour tous', 'À la 4ème A'].sort());
    expect(await seen(prof)).toEqual(
      expect.arrayContaining(['Aux enseignants', 'Pour tous']),
    );
    expect(await seen(prof)).not.toContain('Aux parents');
    expect(await seen(parent)).toEqual(
      expect.arrayContaining(['Aux parents', 'Pour tous']),
    );
    expect(await seen(parent)).not.toContain('Aux enseignants');
  });

  it('une autre école ne voit pas l’annonce', async () => {
    const etranger = await createUser(app, {
      id: 'u-ailleurs',
      phone: '+24107123998',
      role: 'enseignant',
      schoolId: 'o1',
    });
    await post('/school/announcements', ecole, {
      message: 'Interne',
      audience: 'school',
    }).expect(201);
    expect(await received(etranger)).not.toContain('Interne');
  });

  it('le nombre de parents prévenus d’une absence est réel, et l’alerte apparaît chez le parent', async () => {
    const saved = await post('/me/teacher/attendance', prof, {
      classId: '3b',
      date: '2026-12-01',
      entries: [
        { studentId: 's1', status: 'A' },
        { studentId: 's9', status: 'A' }, // parents sans compte
      ],
    }).expect(201);
    expect(saved.body.parentsNotified).toBe(1);
    const { alerts } = await get('/me/parent/alerts', parent);
    expect(alerts[0]).toMatchObject({ hot: true });
    expect(alerts[0].text).toMatch(/^Aïcha a été signalé absent/);
  });

  it('une nouvelle tâche prévient l’élève et ses parents', async () => {
    await post('/me/teacher/tasks', prof, {
      classId: '3b',
      subject: 'Mathématiques',
      type: 'Exercice',
      title: 'Racines carrées',
      description: '',
      due: '2027-01-15',
    }).expect(201);
    expect((await texts(eleve, 'task_new_student'))[0]).toContain(
      'Racines carrées',
    );
    expect((await texts(parent, 'task_new_parent'))[0]).toContain('Aïcha');
  });

  it('le parent est prévenu une seule fois quand la récompense est atteinte', async () => {
    const db = dbOf(app);
    const { points } = await get('/me/student/home', eleve);
    const [link] = await db
      .select()
      .from(studentParents)
      .where(eq(studentParents.studentId, 's1'));
    await db.insert(rewards).values([
      {
        id: 'r-juste',
        ownerId: link!.parentUserId!,
        label: 'Cinéma',
        threshold: points + 1,
      },
      {
        id: 'r-loin',
        ownerId: link!.parentUserId!,
        label: 'Voyage',
        threshold: points + 5000,
      },
    ]);
    const todo = (await get('/me/student/tasks?status=todo', eleve)).tasks;
    await post(`/me/student/tasks/${todo[0].id}/complete`, eleve, {
      evaluation: 'ok',
      seconds: 600,
    }).expect(201);
    const sent = await db
      .select()
      .from(notifications)
      .where(eq(notifications.kind, 'reward_reached'));
    expect(sent.map((n) => n.text)).toEqual([
      'Aïcha a atteint l’objectif de la récompense « Cinéma ».',
    ]);
  });

  it('la décision de l’école sur un rattachement prévient le parent', async () => {
    const db = dbOf(app);
    const token = await createUser(app, {
      id: 'u-parent-neuf',
      phone: '+24107123997',
      role: 'parent',
      schoolId: null,
    });
    // Aïcha a déjà deux parents : la demande attend l'école.
    await post('/me/parent/children/link', token, {
      mode: 'code',
      code: '48291726',
      relation: 'tuteur',
    }).expect(201);
    const pending = (
      (await get('/school/link-requests', ecole)) as {
        id: string;
        parentUserId: string;
      }[]
    ).find((r) => r.parentUserId === 'u-parent-neuf')!;
    await post(`/school/link-requests/${pending.id}/accept`, ecole).expect(201);
    expect(await texts(token, 'link_accepted')).toHaveLength(1);
    const kids = await db
      .select()
      .from(studentParents)
      .where(
        and(
          eq(studentParents.studentId, 's1'),
          eq(studentParents.parentUserId, 'u-parent-neuf'),
        ),
      );
    expect(kids).toHaveLength(1);
  });

  it('l’auteur d’un signalement apprend sa prise en charge, sans détail', async () => {
    const { caseId } = (
      await post('/me/teacher/reports', prof, {
        studentId: 's1',
        kind: 'confidentiel',
        description: 'Fait sensible',
      }).expect(201)
    ).body;
    await post(`/school/cases/${caseId}/acknowledge`, ecole).expect(201);
    const [text] = await texts(prof, 'case_received');
    expect(text).toBeDefined();
    expect(text).not.toMatch(/Aïcha|sensible/);
  });

  it('un parent sans enfant ne voit aucune alerte ni annonce', async () => {
    const token = await createUser(app, {
      id: 'u-sans-enfant',
      phone: '+24107123996',
      role: 'parent',
      schoolId: null,
    });
    expect((await get('/me/parent/alerts', token)).alerts).toEqual([]);
    expect(await get('/me/announcements', token)).toEqual([]);
  });
});
