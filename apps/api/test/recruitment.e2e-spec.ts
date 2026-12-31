import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { eq } from 'drizzle-orm';
import {
  addDays,
  DEMO_SCHOOL_ID,
  todayIso,
  type ApplicationDetail,
  type RecruitmentBoard,
  type SchoolPermission,
  type StaffMember,
} from '@sge/shared';
import { files, notifications, schoolAccess } from '../src/db/schema.js';
import { RecruitmentNoticesService } from '../src/recruitment/recruitment-notices.service.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const PDF = Buffer.from('%PDF-1.4 cv');
const person = {
  firstName: 'Awa',
  lastName: 'Zouma',
  phone: '+24107555001',
  receivedOn: todayIso(),
};

/** Du poste ouvert au dossier du personnel : rien ne s'embauche sans décision, et chacun ne voit que ce que son droit ouvre. */
describe('Recrutement (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;
  let phones = 0;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    school = await c.token('etablissement');
  });

  const get = (path: string, token = school) =>
    c.api().get(path).set(c.as(token));
  const post = (path: string, body: object = {}, token = school) =>
    c.api().post(path).set(c.as(token)).send(body);
  const put = (path: string, body: object, token = school) =>
    c.api().put(path).set(c.as(token)).send(body);
  const created = async (path: string, body: object, token = school) =>
    ((await post(path, body, token).expect(201)).body as { id: string }).id;
  const detail = async (id: string) =>
    (await get(`/school/job-applications/${id}`).expect(200))
      .body as ApplicationDetail;
  const opening = (over: object = {}) =>
    created('/school/job-openings', {
      title: 'Professeur de physique',
      category: 'Enseignant',
      campusId: 'demo-campus-1',
      ...over,
    });
  const upload = async (token = school) =>
    (
      (
        await c
          .api()
          .post('/files')
          .set(c.as(token))
          .field('kind', 'staff')
          .attach('file', PDF, 'cv.pdf')
          .expect(201)
      ).body as { id: string }
    ).id;
  const limited = async (permissions: SchoolPermission[]) => {
    phones += 1;
    const id = `u-recruit-${phones}`;
    const token = await createUser(app, {
      id,
      phone: `+2417000020${phones}`,
      role: 'etablissement',
      schoolId: DEMO_SCHOOL_ID,
    });
    await dbOf(app).insert(schoolAccess).values({
      userId: id,
      schoolId: DEMO_SCHOOL_ID,
      profile: 'Responsable RH',
      permissions,
    });
    return { id, token };
  };

  it('mène une candidature jusqu’au dossier du personnel, pièces comprises', async () => {
    const openingId = await opening();
    const id = await created('/school/job-applications', {
      ...person,
      openingId,
    });
    const fileId = await upload();
    await post(`/school/job-applications/${id}/documents`, {
      category: 'Diplôme',
      label: 'Master',
      fileId,
    }).expect(201);
    const interview = await created(
      `/school/job-applications/${id}/interviews`,
      {
        date: todayIso(),
        time: '09:30',
        interviewers: 'Direction',
      },
    );
    expect((await detail(id)).status).toBe('Entretien');
    await put(`/school/job-interviews/${interview}/result`, {
      rating: 4,
      summary: 'Très bon entretien.',
    }).expect(200);
    const hire = {
      jobTitle: 'Professeur de physique',
      category: 'Enseignant',
      hiredOn: todayIso(),
      campusId: 'demo-campus-1',
    };
    // Pas d'embauche sans avoir retenu la personne.
    await post(`/school/job-applications/${id}/hire`, hire).expect(409);
    await post(`/school/job-applications/${id}/decide`, {
      status: 'Retenue',
    }).expect(201);
    const { staffId } = (
      await post(`/school/job-applications/${id}/hire`, hire).expect(201)
    ).body as { staffId: string };

    const member = (await get(`/school/staff/${staffId}`).expect(200))
      .body as StaffMember;
    expect(member).toMatchObject({
      firstName: 'Awa',
      phone: person.phone,
      jobTitle: 'Professeur de physique',
    });
    expect(member.documents).toMatchObject([{ label: 'Master', fileId }]);
    await get(`/files/${fileId}`).expect(200);
    expect(await detail(id)).toMatchObject({
      status: 'Embauchée',
      staffId,
      rating: 4,
      documents: [],
    });
    const board = (await get('/school/recruitment').expect(200))
      .body as RecruitmentBoard;
    expect(board.openings.find((o) => o.id === openingId)).toMatchObject({
      open: 0,
      hired: 1,
    });
    // Une embauche ne se refait pas et ne s'efface pas.
    await post(`/school/job-applications/${id}/hire`, hire).expect(409);
    await c
      .api()
      .delete(`/school/job-applications/${id}`)
      .set(c.as(school))
      .expect(409);
  });

  it('refuse les doublons, les postes fermés et un refus sans motif', async () => {
    const openingId = await opening();
    const id = await created('/school/job-applications', {
      ...person,
      openingId,
    });
    // Même numéro, écrit au format national.
    await post('/school/job-applications', {
      ...person,
      phone: '07 55 50 01',
      openingId,
    }).expect(409);
    await post(`/school/job-applications/${id}/decide`, {
      status: 'Refusée',
    }).expect(400);
    await post(`/school/job-applications/${id}/decide`, {
      status: 'Refusée',
      note: 'Diplôme manquant',
    }).expect(201);
    await post(`/school/job-applications/${id}/interviews`, {
      date: todayIso(),
      time: '10:00',
    }).expect(409);
    await put(`/school/job-openings/${openingId}/state`, {
      closed: true,
    }).expect(200);
    await post('/school/job-applications', {
      ...person,
      phone: '+24107555002',
      openingId,
    }).expect(409);
    // Un poste qui a des candidatures ne se supprime pas.
    await c
      .api()
      .delete(`/school/job-openings/${openingId}`)
      .set(c.as(school))
      .expect(409);
    await post('/school/job-openings', {
      title: 'x',
      category: 'Enseignant',
      campusId: 'inconnu',
    }).expect(400);
  });

  it('efface une candidature avec ses fichiers', async () => {
    const id = await created('/school/job-applications', person);
    const fileId = await upload();
    await post(`/school/job-applications/${id}/documents`, {
      category: 'Autre',
      fileId,
    }).expect(201);
    await c
      .api()
      .delete(`/school/job-applications/${id}`)
      .set(c.as(school))
      .expect(200);
    await get(`/school/job-applications/${id}`).expect(404);
    expect(
      await dbOf(app).select().from(files).where(eq(files.id, fileId)),
    ).toEqual([]);
  });

  it('réserve les candidatures à ceux qui recrutent, et l’embauche à ceux qui créent des dossiers', async () => {
    const id = await created('/school/job-applications', person);
    const fileId = await upload();
    await post(`/school/job-applications/${id}/documents`, {
      category: 'Autre',
      fileId,
    }).expect(201);
    const reader = await limited(['staff.read']);
    await get('/school/recruitment', reader.token).expect(403);
    await get(`/school/job-applications/${id}`, reader.token).expect(403);
    await get(`/files/${fileId}`, reader.token).expect(404);

    const recruiter = await limited(['staff.read', 'recruitment.manage']);
    await get(`/files/${fileId}`, recruiter.token).expect(200);
    await post(
      `/school/job-applications/${id}/decide`,
      { status: 'Retenue' },
      recruiter.token,
    ).expect(201);
    await post(
      `/school/job-applications/${id}/hire`,
      { jobTitle: 'x', category: 'Enseignant', hiredOn: todayIso() },
      recruiter.token,
    ).expect(403);
  });

  it('prévient les recruteurs d’une candidature et des entretiens proches, une seule fois', async () => {
    const recruiter = await limited(['staff.read', 'recruitment.manage']);
    const id = await created('/school/job-applications', person);
    for (const days of [1, 5])
      await created(`/school/job-applications/${id}/interviews`, {
        date: addDays(todayIso(), days),
        time: '08:00',
      });
    const scheduler = app.get(RecruitmentNoticesService);
    await scheduler.remind();
    await scheduler.remind();
    const kinds = (
      await dbOf(app)
        .select({ kind: notifications.kind })
        .from(notifications)
        .where(eq(notifications.userId, recruiter.id))
    ).map((notice) => notice.kind);
    expect(kinds.sort()).toEqual(['staff_application', 'staff_interview']);
  });
});
