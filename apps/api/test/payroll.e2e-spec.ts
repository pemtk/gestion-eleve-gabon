import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import {
  DEMO_SCHOOL_ID,
  type PayrollPeriod,
  type PayrollPeriodDetail,
  type Payslip,
  type SchoolPermission,
} from '@sge/shared';
import {
  auditLog,
  payrollRevisions,
  schoolAccess,
  staffAttendance,
  staffContracts,
  staffLeaves,
  teachingSessions,
} from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const MONTH = '2026-11';
const [CLERK, TEACHER, GUARD] = [
  'demo-staff-1',
  'demo-staff-2',
  'demo-staff-3',
];

/** Paie : calcul à partir des données RH, étapes, corrections et bulletins. Tous les taux de ce fichier sont fictifs. */
describe('Paie (PostgreSQL)', () => {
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
    // Contrats de la démonstration ramenés à des dates fixes, pour un mois de paie connu.
    await dbOf(app)
      .update(staffContracts)
      .set({ startDate: '2025-01-01', endDate: null });
  });

  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    body?: object,
    token = a,
  ) => c.api()[method](`/school/${path}`).set(c.as(token)).send(body);
  const prepare = async () =>
    (await call('post', 'payroll-periods', { month: MONTH }).expect(201)).body
      .id as string;
  const read = async (id: string) =>
    (await call('get', `payroll-periods/${id}`).expect(200))
      .body as PayrollPeriodDetail;
  const rowOf = async (id: string, staffId: string) =>
    (await read(id)).rows.find((row) => row.staffId === staffId)!;
  const step = (id: string, action: string, body: object = {}, token = a) =>
    call('post', `payroll-periods/${id}/${action}`, body, token);
  const item = (body: object) => call('post', 'pay-items', body);
  const limited = async (permissions: SchoolPermission[]) => {
    const id = `u-paie-${++phones}`;
    const token = await createUser(app, {
      id,
      phone: `0600${String(2000 + phones)}`,
      role: 'etablissement',
      schoolId: DEMO_SCHOOL_ID,
    });
    await dbOf(app).insert(schoolAccess).values({
      userId: id,
      schoolId: DEMO_SCHOOL_ID,
      profile: 'Comptable',
      permissions,
    });
    return token;
  };

  it('calcule chaque bulletin à partir du contrat, des rubriques et des heures validées', async () => {
    await item({
      name: 'Caisse',
      kind: 'Cotisation',
      method: 'Taux',
      rate: '3.5',
      employerRate: '10',
    }).expect(201);
    await item({
      name: 'Responsabilité',
      kind: 'Prime ou indemnité',
      method: 'Montant',
      amount: '10000',
      everyone: false,
      people: [{ staffId: CLERK, amount: '20000' }],
    }).expect(201);
    const session = (date: string, validated: boolean) => ({
      schoolId: DEMO_SCHOOL_ID,
      entryId: 'cours',
      date,
      startTime: '08:00',
      endTime: '10:00',
      className: '6e',
      subject: 'Maths',
      teacherId: 't1',
      status: 'Dispensé',
      validatedAt: validated ? new Date() : null,
    });
    await dbOf(app)
      .insert(teachingSessions)
      .values([
        session('2026-11-02', true),
        session('2026-11-09', true),
        session('2026-11-16', false),
        session('2026-12-07', true),
      ]);
    const id = await prepare();
    // 320 000 + 20 000 ; 3,5 % de 340 000
    expect(await rowOf(id, CLERK)).toMatchObject({
      gross: '340000.00',
      deductions: '11900.00',
      net: '328100.00',
      warnings: [],
    });
    // 180 000 + 4 h à 3 500 ; le cours non validé est signalé et n'est pas payé
    const teacher = await rowOf(id, TEACHER);
    expect(teacher.gross).toBe('194000.00');
    expect(teacher.warnings.join()).toContain('1 cours donné non validé');
    // contrat non signé : pas de bulletin, mais la personne est signalée
    expect((await read(id)).withoutContract.map((x) => x.id)).toEqual([
      'demo-staff-4',
    ]);
    const [period] = (await call('get', 'payroll-periods'))
      .body as PayrollPeriod[];
    expect(period).toMatchObject({ payslips: 3, employer: '74400.00' });
    await call('post', 'payroll-periods', { month: MONTH }).expect(409);
    await call('post', 'payroll-periods', { month: '2099-01' }).expect(409);
  });

  it('ne retient les absences que si l’école a réglé le nombre de jours payés', async () => {
    const db = dbOf(app);
    const absent = {
      schoolId: DEMO_SCHOOL_ID,
      staffId: GUARD,
      status: 'Absent',
    };
    await db.insert(staffLeaves).values({
      id: 'sans-solde',
      schoolId: DEMO_SCHOOL_ID,
      staffId: GUARD,
      type: 'Sans solde',
      deducts: false,
      unpaid: true,
      startDate: '2026-10-29',
      endDate: '2026-11-03', // deux jours en novembre
      days: '5',
      status: 'Approuvé',
    });
    await db.insert(staffAttendance).values([
      { ...absent, date: '2026-11-03' }, // déjà en congé : non compté deux fois
      { ...absent, date: '2026-11-10' },
      { ...absent, date: '2026-11-11', justified: true },
    ]);
    const id = await prepare();
    expect((await rowOf(id, GUARD)).gross).toBe('210000.00');
    expect((await rowOf(id, GUARD)).warnings.join()).toContain('3 jour(s)');
    await call('put', 'payroll-settings', { dayDivisor: 30 }).expect(200);
    await step(id, 'calculate').expect(201);
    expect(await rowOf(id, GUARD)).toMatchObject({
      gross: '189000.00',
      warnings: [],
    });
  });

  it('fige la paie à la clôture ; la rouvrir garde une copie et le motif', async () => {
    const id = await prepare();
    const slip = (await rowOf(id, CLERK)).id;
    await call('get', `payslips/${slip}/pdf`).expect(409);
    await step(id, 'close').expect(409);
    const line = (
      await call('post', `payslips/${slip}/adjustments`, {
        label: 'Rappel',
        gain: true,
        amount: '5000.50',
      }).expect(201)
    ).body.id as string;
    // le bulletin garde son identifiant et son élément propre après un nouveau calcul
    await step(id, 'calculate').expect(201);
    expect(
      (await call('get', `payslips/${slip}`).expect(200)).body,
    ).toMatchObject({
      net: '325000.50',
      adjustments: [{ id: line, label: 'Rappel' }],
    } as Partial<Payslip>);
    await step(id, 'validate').expect(201);
    await step(id, 'close').expect(201);

    await dbOf(app).update(staffContracts).set({ baseSalary: '1' });
    await step(id, 'calculate').expect(409);
    await call('delete', `pay-adjustments/${line}`).expect(409);
    expect((await rowOf(id, CLERK)).net).toBe('325000.50');
    for (const path of [`payslips/${slip}/pdf`, `payroll-periods/${id}/pdf`]) {
      const pdf = await call('get', path).expect(200);
      expect(pdf.headers['content-type']).toContain('application/pdf');
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    }

    await step(id, 'reopen').expect(400);
    await step(id, 'reopen', { reason: 'Prime oubliée' }).expect(201);
    expect((await read(id)).revisions).toMatchObject([
      { reason: 'Prime oubliée', net: '715000.50' },
    ]);
    const [copy] = await dbOf(app).select().from(payrollRevisions);
    expect(copy?.payslips).toHaveLength(3);
    await step(id, 'calculate').expect(201);
    expect((await rowOf(id, CLERK)).net).toBe('5001.50');
  });

  it('bloque un net négatif et sépare préparation et validation', async () => {
    await item({
      name: 'Retenue',
      kind: 'Retenue',
      method: 'Montant',
      amount: '900000',
      everyone: false,
      people: [{ staffId: CLERK }],
    }).expect(201);
    const id = await prepare();
    await step(id, 'validate').expect(409);
    const accountant = await limited([
      'staff.read',
      'salary.read',
      'payroll.prepare',
    ]);
    await call('get', `payroll-periods/${id}`, undefined, accountant).expect(
      200,
    );
    await step(id, 'validate', {}, accountant).expect(403);
    const reader = await limited(['staff.read', 'salary.read']);
    await call('get', 'payroll-periods', undefined, reader).expect(403);
    await call('get', 'pay-items', undefined, reader).expect(403);
    const reads = await dbOf(app)
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'payroll.read'));
    expect(reads.some((entry) => entry.resourceId === id)).toBe(true);
  });
});
