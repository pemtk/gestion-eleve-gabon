import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import {
  addDays,
  DEMO_PASSWORD,
  DEMO_SCHOOL_ID,
  SECOND_SCHOOL_DIRECTOR,
  todayIso,
  type ContractAlert,
  type StaffContract,
  type StaffMember,
} from '@sge/shared';
import {
  auditLog,
  orgSubscriptions,
  staffContracts,
} from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj');
const PERSON = {
  firstName: 'Judith',
  lastName: 'Ngaïssona',
  category: 'Administratif',
  jobTitle: 'Secrétaire',
};
const CDD = {
  type: 'CDD',
  startDate: '2020-01-01',
  endDate: '2020-12-31',
  signedOn: '2020-01-01',
  payMode: 'Mensuel',
  baseSalary: '185000.50',
};

/** Ressources humaines : dossiers, contrats, documents, et leur cloisonnement entre écoles. */
describe('Personnel (PostgreSQL)', () => {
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
    b = (
      await c
        .api()
        .post('/auth/login')
        .send({
          mode: 'password',
          phone: SECOND_SCHOOL_DIRECTOR.phone,
          password: DEMO_PASSWORD,
        })
        .expect(201)
    ).body.accessToken;
  });

  type Method = 'get' | 'post' | 'put' | 'delete';
  const call = (method: Method, path: string, token = a, body?: object) =>
    c.api()[method](`/school/${path}`).set(c.as(token)).send(body);
  const create = async (body: object = {}, token = a) =>
    (await call('post', 'staff', token, { ...PERSON, ...body }).expect(201))
      .body as { id: string; number: string };
  const member = async (id: string) =>
    (await call('get', `staff/${id}`).expect(200)).body as StaffMember;
  const upload = async (token = a) =>
    (
      await c
        .api()
        .post('/files')
        .set(c.as(token))
        .field('kind', 'staff')
        .attach('file', PDF, {
          filename: 'diplome.pdf',
          contentType: 'application/pdf',
        })
        .expect(201)
    ).body.id as string;

  it('crée un dossier avec un matricule automatique et le numéro au format du pays', async () => {
    const first = await create({ phone: '70 12 34 56' }, b);
    expect(first.number).toBe('P-0001');
    expect((await create({}, b)).number).toBe('P-0002');
    const list = (await call('get', 'staff', b).expect(200)).body;
    expect(list.rows[0].phone).toBe('+23670123456');
    // deux créations simultanées ne reçoivent jamais le même matricule
    const both = await Promise.all([create({}, b), create({}, b)]);
    expect(new Set(both.map((x) => x.number)).size).toBe(2);
    await call('post', 'staff', b, { ...PERSON, number: 'P-0001' }).expect(409);
  });

  it('cherche, filtre et exporte sans jamais montrer de rémunération', async () => {
    const names = async (query: string) =>
      (await call('get', `staff?${query}`).expect(200)).body.rows.map(
        (row: { lastName: string }) => row.lastName,
      );
    expect(await names('q=serge%20ndong')).toEqual(['Ndong']);
    expect(await names('q=P-0003')).toEqual(['Boukandou']);
    expect(await names('q=%25')).toEqual([]);
    expect(await names('campusId=demo-campus-2')).toEqual(['Ibinga']);
    expect(await names('category=Enseignant')).toEqual(['Ndong']);

    const csv = (await call('get', 'staff-export.csv').expect(200)).text;
    expect(csv.split('\r\n')).toHaveLength(5);
    const publicAnswers = [
      csv,
      JSON.stringify((await call('get', 'staff')).body),
      JSON.stringify((await call('get', 'staff/demo-staff-1')).body),
      JSON.stringify((await call('get', 'staff-contracts')).body),
    ].join();
    expect(publicAnswers).not.toMatch(/320000|210000|120000|baseSalary/);
  });

  it('garde l’historique des changements avec leur motif', async () => {
    const { id } = await create();
    const department = (
      await call('post', 'departments', a, { name: 'Finances' }).expect(201)
    ).body.id;
    await call('put', `staff/${id}`, a, {
      ...PERSON,
      jobTitle: 'Comptable',
      departmentId: department,
      phone: '+23670123456',
      reason: 'Promotion',
    }).expect(200);
    const saved = await member(id);
    expect(saved.number).toBe('P-0005'); // conservé quand il n'est pas renvoyé
    expect(saved.department).toBe('Finances');
    expect(saved.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: 'Fonction',
          from: 'Secrétaire',
          to: 'Comptable',
          reason: 'Promotion',
        }),
        expect.objectContaining({ label: 'Département', to: 'Finances' }),
        expect.objectContaining({
          label: 'Informations personnelles modifiées',
        }),
      ]),
    );
    await call('put', `staff/${id}`, a, { ...PERSON, managerId: id }).expect(
      400,
    );
    await call('delete', `departments/${department}`).expect(409);
  });

  it('archive et réactive un dossier, sans suppression possible', async () => {
    await call('post', 'staff/demo-staff-3/archive', a, {
      leftOn: '1999-01-01',
      reason: 'x',
    }).expect(400);
    await call('post', 'staff/demo-staff-3/archive', a, {
      leftOn: todayIso(),
      reason: 'Démission',
    }).expect(201);
    expect((await call('get', 'staff')).body.total).toBe(3);
    expect((await call('get', 'staff?archived=true')).body.total).toBe(1);
    // son contrat bientôt fini ne demande plus d'action
    const alerts = (await call('get', 'staff-contracts'))
      .body as ContractAlert[];
    expect(alerts.map((x) => x.staffId)).toEqual(['demo-staff-4']);
    await call('put', 'staff/demo-staff-3', a, PERSON).expect(409);
    await call('post', 'staff/demo-staff-3/contracts', a, CDD).expect(409);
    await call('post', 'staff/demo-staff-3/reactivate').expect(201);
    await call('post', 'staff/demo-staff-3/reactivate').expect(409);
    expect((await member('demo-staff-3')).status).toBe('Actif');
    await call('delete', 'staff/demo-staff-3').expect(404);
  });

  it('nomme un responsable de campus, retiré à son départ', async () => {
    const manager = async () =>
      (await call('get', 'staff-structure', a)).body.campuses.find(
        (campus: { id: string }) => campus.id === 'demo-campus-2',
      ).managerName;
    const body = { name: 'Annexe', managerId: 'demo-staff-1' };
    await call('put', 'campuses/demo-campus-2', a, body).expect(200);
    expect(await manager()).toBe('Moussavou Claire');
    await call('post', 'staff/demo-staff-1/archive', a, {
      leftOn: todayIso(),
      reason: 'Démission',
    }).expect(201);
    expect(await manager()).toBeNull();
    await call('put', 'campuses/demo-campus-2', a, body).expect(404);
  });

  it('suit un contrat de la signature à la rupture, avec des montants exacts et des lectures tracées', async () => {
    const { id } = await create();
    const contract = (
      await call('post', `staff/${id}/contracts`, a, {
        ...CDD,
        signedOn: null,
        startDate: todayIso(),
        endDate: addDays(todayIso(), 300),
        hourlyRate: '999',
      }).expect(201)
    ).body as { id: string; reference: string };
    expect(contract.reference).toBe('P-0005-C1');
    const read = async () =>
      (
        (await call('get', `staff/${id}/contracts`).expect(200))
          .body as StaffContract[]
      )[0]!;
    expect(await read()).toMatchObject({
      baseSalary: '185000.50',
      hourlyRate: null,
      state: 'En attente de signature',
    });
    const path = `staff-contracts/${contract.id}`;
    const end = { terminatedOn: todayIso(), reason: 'Faute grave' };
    await call('post', `${path}/terminate`, a, end).expect(409);
    await call('post', `${path}/sign`, a, {
      signedOn: addDays(todayIso(), 2),
    }).expect(400);
    await call('post', `${path}/sign`, a, { signedOn: todayIso() }).expect(201);
    expect((await read()).state).toBe('En cours');
    await call('delete', path).expect(409);
    await call('post', `${path}/terminate`, a, end).expect(201);
    expect(await read()).toMatchObject({
      state: 'Rompu',
      endReason: 'Faute grave',
    });
    const reads = await dbOf(app)
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'staff.salary.read'),
          eq(auditLog.resourceId, id),
        ),
      );
    expect(reads).toHaveLength(3);
  });

  it('signale les contrats à traiter selon le délai de l’école, jusqu’au renouvellement', async () => {
    const ids = async () =>
      ((await call('get', 'staff-contracts')).body as ContractAlert[]).map(
        (x) => x.staffId,
      );
    const badge = async () =>
      (await c.api().get('/nav').set(c.as(a))).body.find(
        (x: { to: string }) => x.to === '/ecole/personnel',
      ).badge;
    expect(await ids()).toEqual(['demo-staff-3', 'demo-staff-4']);
    expect(await badge()).toBe('2');
    await call('put', 'staff-settings', a, { contractAlertDays: 7 }).expect(
      200,
    );
    expect(await ids()).toEqual(['demo-staff-4']);
    await call('put', 'staff-settings', a, { contractAlertDays: 30 }).expect(
      200,
    );
    await call('post', 'staff/demo-staff-3/contracts', a, {
      ...CDD,
      type: 'CDI',
      signedOn: todayIso(),
      startDate: addDays(todayIso(), 15),
      endDate: null,
    }).expect(201);
    expect(await ids()).toEqual(['demo-staff-4']);
  });

  it('ouvre un dossier pour chaque enseignant qui n’en a pas, une seule fois', async () => {
    const missing = (await call('get', 'staff-summary')).body
      .teachersWithoutFile;
    expect(missing).toBeGreaterThan(0);
    expect(
      (await call('post', 'staff-from-teachers').expect(201)).body.created,
    ).toBe(missing);
    expect(
      (await call('post', 'staff-from-teachers').expect(201)).body.created,
    ).toBe(0);
    expect((await call('get', 'staff-summary')).body.teachersWithoutFile).toBe(
      0,
    );
  });

  it('réserve les documents à la direction de l’école et trace chaque lecture', async () => {
    const fileId = await upload();
    const doc = (
      await call('post', 'staff/demo-staff-1/documents', a, {
        category: 'Diplôme',
        label: 'Licence',
        fileId,
      }).expect(201)
    ).body.id as string;
    expect((await member('demo-staff-1')).documents).toMatchObject([
      { category: 'Diplôme', label: 'Licence', fileName: 'diplome.pdf' },
    ]);
    await c.api().get(`/files/${fileId}`).set(c.as(a)).expect(200);
    await c.api().get(`/files/${fileId}`).set(c.as(b)).expect(404);
    const teacher = await c.token('enseignant');
    await c.api().get(`/files/${fileId}`).set(c.as(teacher)).expect(404);
    const reads = await dbOf(app)
      .select({ outcome: auditLog.outcome })
      .from(auditLog)
      .where(eq(auditLog.resourceId, fileId));
    expect(reads.map((x) => x.outcome)).toEqual(['ok', 'refuse', 'refuse']);
    await call('delete', `staff-documents/${doc}`, b).expect(404);
    await call('delete', `staff-documents/${doc}`).expect(200);
    await c.api().get(`/files/${fileId}`).set(c.as(a)).expect(404);
  });

  it('une école ne voit ni ne modifie le personnel d’une autre', async () => {
    expect((await call('get', 'staff', b)).body.total).toBe(0);
    expect((await call('get', 'staff-contracts', b)).body).toEqual([]);
    expect((await call('get', 'staff-structure', b)).body).toMatchObject({
      campuses: [],
      departments: [],
      managers: [],
    });
    const id = 'demo-staff-1';
    await call('get', `staff/${id}`, b).expect(404);
    await call('get', `staff/${id}/contracts`, b).expect(404);
    await call('put', `staff/${id}`, b, PERSON).expect(404);
    await call('post', `staff/${id}/archive`, b, {
      leftOn: todayIso(),
      reason: 'x',
    }).expect(404);
    await call('post', `staff/${id}/contracts`, b, CDD).expect(404);
    await call('post', `staff/${id}/documents`, b, {
      category: 'Autre',
      fileId: await upload(b),
    }).expect(404);
    const contract = 'staff-contracts/demo-contract-4';
    await call('post', `${contract}/sign`, b, { signedOn: todayIso() }).expect(
      404,
    );
    await call('delete', contract, b).expect(404);
    await call('put', 'campuses/demo-campus-1', b, { name: 'X' }).expect(404);
    await call('delete', 'departments/demo-dept-1', b).expect(404);
    await call('post', 'campuses', b, { name: 'X', managerId: id }).expect(404);
    // ni s'y rattacher : campus, responsable ou enseignant d'une autre école
    for (const link of [
      { campusId: 'demo-campus-1' },
      { departmentId: 'demo-dept-1' },
      { managerId: id },
      { teacherId: 't2' },
    ])
      await call('post', 'staff', b, { ...PERSON, ...link }).expect(400);
  });

  it('refuse les autres profils, et toute écriture si l’abonnement est suspendu', async () => {
    for (const role of ['enseignant', 'parent', 'agent', 'admin'] as const) {
      const token = await c.token(role);
      await call('get', 'staff', token).expect(403);
      await call('get', 'staff/demo-staff-2/contracts', token).expect(403);
    }
    await dbOf(app)
      .update(orgSubscriptions)
      .set({ active: false })
      .where(eq(orgSubscriptions.orgId, DEMO_SCHOOL_ID));
    await call('get', 'staff').expect(200);
    await call('post', 'staff', a, PERSON).expect(403);
    await call('delete', 'staff-contracts/demo-contract-4').expect(403);
    expect(await dbOf(app).$count(staffContracts)).toBe(4);
  });
});
