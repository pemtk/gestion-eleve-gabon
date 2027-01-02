import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { eq } from 'drizzle-orm';
import {
  addDays,
  DEMO_SCHOOL_ID,
  todayIso,
  type MyLeaves,
  type MyPay,
  type MyPresence,
  type MyStaffFile,
  type NavItem,
  type SchoolPermission,
  type StaffChangeRequest,
  type StaffMember,
} from '@sge/shared';
import {
  classes,
  notifications,
  schoolAccess,
  staff,
  staffContracts,
  staffDocuments,
  staffLoans,
  timetableEntries,
  users,
} from '../src/db/schema.js';
import { StaffAlertsScheduler } from '../src/staff/portal/staff-alerts.scheduler.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const GUARD = 'demo-staff-3';
const contact = {
  phone: '+24107000005',
  email: 'alain@example.com',
  address: 'Quartier Louis',
  emergencyName: '',
  emergencyPhone: '',
};

/** « Mon dossier » : chacun ne voit que le sien, et rien n'y change sans l'accord de l'école. */
describe('Portail du personnel (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;
  let guard: string;
  let phones = 0;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    [school, guard] = await Promise.all([
      c.token('etablissement'),
      c.token('personnel'),
    ]);
    await dbOf(app)
      .update(staffContracts)
      .set({ startDate: '2025-01-01', endDate: null });
  });

  const get = (path: string, token: string) =>
    c.api().get(path).set(c.as(token));
  const read = async <T>(path: string, token: string) =>
    (await get(path, token).expect(200)).body as T;
  const post = (path: string, token: string, body: object = {}) =>
    c.api().post(path).set(c.as(token)).send(body);
  const noticesOf = async (userId: string) =>
    (
      await dbOf(app)
        .select({ kind: notifications.kind, target: notifications.target })
        .from(notifications)
        .where(eq(notifications.userId, userId))
    ).filter((notice) => notice.kind?.startsWith('staff_'));
  const limited = async (permissions: SchoolPermission[]) => {
    phones += 1;
    const id = `u-limited-${phones}`;
    const token = await createUser(app, {
      id,
      phone: `+2417000010${phones}`,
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
  const closedPayroll = async () => {
    const { id } = (
      await post('/school/payroll-periods', school, {
        month: todayIso().slice(0, 7),
      }).expect(201)
    ).body as { id: string };
    await post(`/school/payroll-periods/${id}/validate`, school).expect(201);
    return {
      id,
      close: () =>
        post(`/school/payroll-periods/${id}/close`, school).expect(201),
    };
  };

  it('montre à chacun son propre dossier, sans historique interne ni document non partagé', async () => {
    const mine = await read<MyStaffFile>('/me/staff', guard);
    expect(mine).toMatchObject({ id: GUARD, lastName: 'Boukandou' });
    expect(mine.teaches).toBe(false);
    expect(mine).not.toHaveProperty('events');
    expect(mine).not.toHaveProperty('userId');
    const teacher = await c.token('enseignant');
    expect((await read<MyStaffFile>('/me/staff', teacher)).teaches).toBe(true);
    // Une personne sans dossier relié, la direction par exemple, n'a rien à ouvrir.
    await get('/me/staff', school).expect(404);
    await get('/me/staff', await c.token('parent')).expect(403);
    // Le compte du personnel n'ouvre aucune autre donnée de l'école.
    for (const path of [
      '/school/staff',
      '/school/students',
      '/dashboard/ecole',
    ])
      await get(path, guard).expect(403);
  });

  it('n’affiche « Mon dossier » au menu que s’il est ouvert', async () => {
    const labels = async (token: string) =>
      (await read<NavItem[]>('/nav', token)).map((item) => item.label);
    expect(await labels(guard)).toContain('Mon dossier');
    expect(await labels(school)).not.toContain('Mon dossier');
    expect(await labels(school)).toContain('Notifications');
    await post(`/school/staff/${GUARD}/portal/close`, school).expect(201);
    await post('/school/staff/demo-staff-2/portal/close', school).expect(201);
    expect(await labels(await c.token('enseignant'))).not.toContain(
      'Mon dossier',
    );
    await get('/me/staff', guard).expect(404);
  });

  it('ouvre l’accès par le numéro de téléphone, une seule fois, avec le droit de voir les salaires', async () => {
    const open = (id: string, token = school) =>
      post(`/school/staff/${id}/portal/open`, token);
    await open('demo-staff-1').expect(400); // aucun numéro
    const setPhone = (phone: string) =>
      dbOf(app)
        .update(staff)
        .set({ phone })
        .where(eq(staff.id, 'demo-staff-1'));
    // Le numéro d'un parent, puis celui d'un collègue dont le dossier est déjà ouvert.
    await setPhone('+24106442187');
    await open('demo-staff-1').expect(409);
    await setPhone('+24107000005');
    await open('demo-staff-1').expect(409);
    await setPhone('+24107999111');
    const rh = await limited(['staff.read', 'staff.write']);
    await open('demo-staff-1', rh.token).expect(403);
    expect((await open('demo-staff-1').expect(201)).body).toEqual({
      invited: true,
      smsSent: true,
    });
    await open('demo-staff-1').expect(409);
    const member = await read<StaffMember>(
      '/school/staff/demo-staff-1',
      school,
    );
    expect(member.portal).toBe('Invitation envoyée');
    const [account] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.phone, '+24107999111'));
    expect(account).toMatchObject({ role: 'personnel', activated: false });
    await post('/school/staff/demo-staff-1/portal/resend', school).expect(201);
    // Fermé puis rouvert : le même compte est repris, sans nouvel SMS.
    await post('/school/staff/demo-staff-1/portal/close', school).expect(201);
    expect((await open('demo-staff-1').expect(201)).body).toEqual({
      invited: false,
      smsSent: false,
    });
  });

  it('ouvre d’un coup le dossier des enseignants qui ont un compte', async () => {
    const teacher = await c.token('enseignant');
    await post('/school/staff/demo-staff-2/portal/close', school).expect(201);
    await get('/me/staff', teacher).expect(404);
    const { body } = await post('/school/staff-portal/teachers', school).expect(
      201,
    );
    expect(body).toEqual({ count: 1 });
    await get('/me/staff', teacher).expect(200);
  });

  it('suit une demande de congé de la personne jusqu’à la décision, avec une alerte à chaque étape', async () => {
    const start = addDays(todayIso(), 30);
    const wanted = { type: 'Maladie', startDate: start, endDate: start };
    // Une date non travaillée (dimanche) serait refusée : on couvre deux jours.
    const { id } = (
      await post('/me/staff/leaves', guard, {
        ...wanted,
        endDate: addDays(start, 1),
      }).expect(201)
    ).body as { id: string };
    const approver = await limited(['staff.read', 'leave.approve']);
    expect((await noticesOf('u-ecole')).map((notice) => notice.kind)).toEqual([
      'staff_leave_requested',
    ]);
    await post(`/school/staff-leaves/${id}/approve`, approver.token, {}).expect(
      201,
    );
    expect(await noticesOf('u-personnel')).toEqual([
      { kind: 'staff_leave_decided', target: '' },
    ]);
    const { leaves, settings } = await read<MyLeaves>(
      '/me/staff/leaves',
      guard,
    );
    expect(leaves[0]).toMatchObject({ id, status: 'Approuvé' });
    expect(settings.types.length).toBeGreaterThan(0);
    // Une fois accordé, seul l'établissement peut l'annuler ; et le congé d'un autre est introuvable.
    await post(`/me/staff/leaves/${id}/cancel`, guard).expect(409);
    await post('/me/staff/leaves/demo-leave-1/cancel', guard).expect(404);
    const later = addDays(start, 10);
    const second = (
      await post('/me/staff/leaves', guard, {
        ...wanted,
        startDate: later,
        endDate: addDays(later, 1),
      }).expect(201)
    ).body as { id: string };
    await post(`/me/staff/leaves/${second.id}/cancel`, guard).expect(204);
  });

  it('ne change une coordonnée qu’après l’accord de l’école', async () => {
    await post('/me/staff/changes', guard, contact).expect(201);
    await post('/me/staff/changes', guard, contact).expect(409);
    const phoneOf = async () =>
      (await read<StaffMember>(`/school/staff/${GUARD}`, school)).address;
    expect(await phoneOf()).toBe('');
    const [request] = await read<StaffChangeRequest[]>(
      '/school/staff-changes',
      school,
    );
    expect(request!.changes.map((change) => change.field)).toEqual(
      expect.arrayContaining(['email', 'address']),
    );
    const decide = (body: object, token = school) =>
      post(`/school/staff-changes/${request!.id}/decide`, token, body);
    await decide({ accepted: false }).expect(400);
    await decide({ accepted: true }, guard).expect(403);
    await decide({ accepted: true }).expect(201);
    await decide({ accepted: true }).expect(409);
    expect(await phoneOf()).toBe('Quartier Louis');
    expect((await read<MyStaffFile>('/me/staff', guard)).change?.status).toBe(
      'Accepté',
    );
    await post('/me/staff/changes', guard, contact).expect(400); // rien de nouveau
  });

  it('donne accès au bulletin clôturé et à ses versements, jamais à un brouillon ni à celui d’un autre', async () => {
    const period = await closedPayroll();
    const slips = (
      await read<{ rows: { id: string; staffId: string; net: string }[] }>(
        `/school/payroll-periods/${period.id}`,
        school,
      )
    ).rows;
    const own = slips.find((slip) => slip.staffId === GUARD)!;
    const other = slips.find((slip) => slip.staffId !== GUARD)!;
    expect((await read<MyPay>('/me/staff/pay', guard)).payslips).toEqual([]);
    await get(`/me/staff/payslips/${own.id}`, guard).expect(404);
    await period.close();
    await post(`/school/payslips/${own.id}/payments`, school, {
      paidOn: todayIso(),
      method: 'Espèces',
      account: 'Caisse interne',
      amount: '1000',
    }).expect(201);
    expect((await read<MyPay>('/me/staff/pay', guard)).payslips).toMatchObject([
      { id: own.id, net: own.net, paid: '1000.00' },
    ]);
    const slip = await get(`/me/staff/payslips/${own.id}`, guard).expect(200);
    expect(slip.body.payments).toHaveLength(1);
    expect(JSON.stringify(slip.body)).not.toContain('Caisse interne');
    const pdf = await get(`/me/staff/payslips/${own.id}/pdf`, guard).expect(
      200,
    );
    expect(pdf.headers['content-type']).toBe('application/pdf');
    await get(`/me/staff/payslips/${other.id}`, guard).expect(404);
    await get(`/me/staff/payslips/${other.id}/pdf`, guard).expect(404);
    expect(
      (await noticesOf('u-personnel')).map((notice) => notice.kind).sort(),
    ).toEqual(['staff_paid', 'staff_payslip']);
  });

  it('montre les contrats signés, les présences et les heures de cours', async () => {
    const contracts = await read<{ baseSalary: string }[]>(
      '/me/staff/contracts',
      guard,
    );
    expect(contracts).toHaveLength(1);
    await dbOf(app).update(staffContracts).set({ signedOn: null });
    expect(await read('/me/staff/contracts', guard)).toEqual([]);
    const date = todayIso();
    await c
      .api()
      .put('/school/staff-attendance')
      .set(c.as(school))
      .send({ date, marks: [{ staffId: GUARD, status: 'Absent' }] })
      .expect(200);
    const month = date.slice(0, 7);
    const presence = await read<MyPresence>(
      `/me/staff/presence/${month}`,
      guard,
    );
    expect(presence.days).toMatchObject([{ date, status: 'Absent' }]);
    expect(presence.sessions).toEqual([]);
    expect((await noticesOf('u-personnel'))[0]?.kind).toBe('staff_absence');
    await get('/me/staff/presence/2026-13', guard).expect(400);
    const [room] = await dbOf(app)
      .select()
      .from(classes)
      .where(eq(classes.schoolId, DEMO_SCHOOL_ID));
    await dbOf(app).insert(timetableEntries).values({
      id: 'cours',
      schoolId: DEMO_SCHOOL_ID,
      classId: room!.id,
      subject: 'Mathématiques',
      teacherId: 't1',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '10:00',
    });
    const teaching = await read<MyPresence>(
      `/me/staff/presence/${month}`,
      await c.token('enseignant'),
    );
    expect(teaching.sessions.length).toBeGreaterThan(0);
  });

  it('partage un document choisi par l’école, et lui seul', async () => {
    const upload = (
      await c
        .api()
        .post('/files')
        .set(c.as(school))
        .field('kind', 'staff')
        .attach('file', Buffer.from('%PDF-1.4 test'), {
          filename: 'attestation.pdf',
          contentType: 'application/pdf',
        })
        .expect(201)
    ).body as { id: string };
    const { id } = (
      await post(`/school/staff/${GUARD}/documents`, school, {
        category: 'Attestation ou certificat',
        fileId: upload.id,
      }).expect(201)
    ).body as { id: string };
    const share = (visibleToStaff: boolean) =>
      c
        .api()
        .put(`/school/staff-documents/${id}/visibility`)
        .set(c.as(school))
        .send({ visibleToStaff })
        .expect(200);
    const shown = async () =>
      (await read<MyStaffFile>('/me/staff', guard)).documents.length;
    expect(await shown()).toBe(0);
    await get(`/files/${upload.id}`, guard).expect(404);
    await share(true);
    expect(await shown()).toBe(1);
    await get(`/files/${upload.id}`, guard).expect(200);
    await get(`/files/${upload.id}`, await c.token('enseignant')).expect(404);
    await share(false);
    await get(`/files/${upload.id}`, guard).expect(404);
    expect(await dbOf(app).select().from(staffDocuments)).toHaveLength(1);
  });

  it('prévient une seule fois des contrats à traiter et des échéances, selon les droits de chacun', async () => {
    const rh = await limited(['staff.read']);
    const censor = await limited(['hours.validate']);
    await dbOf(app)
      .update(staffContracts)
      .set({ endDate: addDays(todayIso(), 5) })
      .where(eq(staffContracts.staffId, GUARD));
    const month = todayIso().slice(0, 7);
    await dbOf(app).insert(staffLoans).values({
      id: 'loan-1',
      schoolId: DEMO_SCHOOL_ID,
      staffId: GUARD,
      kind: 'Avance',
      status: 'Versé',
      reason: 'x',
      amount: '1000',
      total: '1000',
      months: 1,
      monthly: '1000',
      startMonth: month,
    });
    await app.get(StaffAlertsScheduler).run();
    const count = (await noticesOf(rh.id)).length;
    expect(count).toBeGreaterThan(0);
    expect(await noticesOf(censor.id)).toEqual([]);
    expect(await noticesOf('u-personnel')).toEqual([
      { kind: 'staff_loan_due', target: '' },
    ]);
    await app.get(StaffAlertsScheduler).run();
    expect(await noticesOf(rh.id)).toHaveLength(count);
    // La personne les lit et les marque comme lues dans son espace.
    const list = await read<{ read: boolean }[]>('/notifications', guard);
    expect(list[0]?.read).toBe(false);
    await post('/notifications/read-all', guard).expect(201);
    expect(
      (await read<{ read: boolean }[]>('/notifications', guard))[0]?.read,
    ).toBe(true);
  });
});
