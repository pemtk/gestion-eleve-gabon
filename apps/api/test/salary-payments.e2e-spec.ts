import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import {
  DEMO_SCHOOL_ID,
  todayIso,
  type LoanDetail,
  type LoanSummary,
  type PayrollPeriodDetail,
  type Payslip,
  type SalaryPayment,
  type SchoolPermission,
} from '@sge/shared';
import { schoolAccess, staffContracts } from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const [CLERK, GUARD] = ['demo-staff-1', 'demo-staff-3'];
const cash = {
  paidOn: '2026-12-01',
  method: 'Espèces',
  account: 'Caisse principale',
  reference: 'R-1',
};

/** Paiement des salaires, avances et prêts : jamais plus que le dû, et rien ne s'efface. */
describe('Paiements, avances et prêts (PostgreSQL)', () => {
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
    await dbOf(app)
      .update(staffContracts)
      .set({ startDate: '2025-01-01', endDate: null });
  });

  const get = async <T>(path: string, token = a) =>
    (await c.api().get(`/school/${path}`).set(c.as(token)).expect(200))
      .body as T;
  const post = (path: string, body: object = {}, token = a) =>
    c.api().post(`/school/${path}`).set(c.as(token)).send(body);
  const period = (id: string) =>
    get<PayrollPeriodDetail>(`payroll-periods/${id}`);
  const rowOf = async (id: string, staffId: string) =>
    (await period(id)).rows.find((row) => row.staffId === staffId)!;
  const prepare = async (month: string) =>
    (
      (await post('payroll-periods', { month }).expect(201)).body as {
        id: string;
      }
    ).id;
  const close = async (id: string) => {
    await post(`payroll-periods/${id}/validate`).expect(201);
    await post(`payroll-periods/${id}/close`).expect(201);
  };
  const lend = async (body: object = {}, terms: object = {}) => {
    const base = { amount: '100000', months: 3, startMonth: '2026-10' };
    const { id } = (
      await post('loans', {
        ...base,
        staffId: CLERK,
        kind: 'Prêt',
        reason: 'Scolarité',
        ...body,
      }).expect(201)
    ).body as { id: string };
    await post(`loans/${id}/approve`, { ...base, ...body, ...terms }).expect(
      204,
    );
    await post(`loans/${id}/disburse`, cash).expect(204);
    return id;
  };
  const loan = (id: string) => get<LoanDetail>(`loans/${id}`);
  const limited = async (permissions: SchoolPermission[]) => {
    const id = `u-caisse-${++phones}`;
    const token = await createUser(app, {
      id,
      phone: `0600${String(3000 + phones)}`,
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

  it('paie en partie puis le reste, sans jamais dépasser le net, même en simultané', async () => {
    const id = await prepare('2026-11');
    const slip = await rowOf(id, CLERK); // net 320 000
    const pay = (amount: string, extra: object = {}) =>
      post(`payslips/${slip.id}/payments`, { ...cash, amount, ...extra });
    await pay('1000').expect(409); // paie non clôturée
    await close(id);
    await pay('0').expect(400);
    await pay('1000', { paidOn: '2099-01-01' }).expect(400);
    await pay('320001').expect(409);
    await pay('120000').expect(201);
    const both = await Promise.all([pay('150000'), pay('150000')]);
    expect(both.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await rowOf(id, CLERK)).toMatchObject({
      net: '320000.00',
      paid: '270000.00',
    });

    const { payments } = await get<Payslip>(`payslips/${slip.id}`);
    expect(payments).toHaveLength(2);
    // une paie dont des salaires sont versés ne se rouvre plus
    await post(`payroll-periods/${id}/reopen`, { reason: 'x' }).expect(409);
    for (const payment of payments) {
      await post(`salary-payments/${payment.id}/cancel`).expect(400);
      await post(`salary-payments/${payment.id}/cancel`, {
        reason: 'Erreur de saisie',
      }).expect(204);
      await post(`salary-payments/${payment.id}/cancel`, {
        reason: 'encore',
      }).expect(404);
    }
    const journal = await get<SalaryPayment[]>('salary-payments?month=2026-12');
    expect(journal).toHaveLength(2);
    expect(journal[0]).toMatchObject({
      month: '2026-11',
      cancelReason: 'Erreur de saisie',
    });
    expect((await rowOf(id, CLERK)).paid).toBe('0');
    await post(`payroll-periods/${id}/reopen`, { reason: 'x' }).expect(201);
    // le bulletin peut disparaître : l'historique des versements annulés reste
    await dbOf(app).delete(staffContracts);
    await post(`payroll-periods/${id}/calculate`).expect(201);
    expect(
      await get<SalaryPayment[]>('salary-payments?month=2026-12'),
    ).toHaveLength(2);
    await c
      .api()
      .get('/school/salary-payments?month=hier')
      .set(c.as(a))
      .expect(400);
  });

  it('paie en groupe exactement ce qui reste dû', async () => {
    const id = await prepare('2026-11');
    await close(id);
    const { rows } = await period(id);
    const slipIds = rows.map((row) => row.id);
    await post(`payslips/${slipIds[0]}/payments`, {
      ...cash,
      amount: '10000',
    }).expect(201);
    const res = await post(`payroll-periods/${id}/payments`, {
      ...cash,
      slipIds,
    }).expect(201);
    expect(res.body).toEqual({ count: 3, amount: '700000.00' });
    expect((await period(id)).paid).toBe('710000.00');
    await post(`payroll-periods/${id}/payments`, { ...cash, slipIds }).expect(
      409,
    );
    await post(`payroll-periods/${id}/payments`, {
      ...cash,
      slipIds: ['inconnu'],
    }).expect(404);
  });

  it('retient une avance sur la paie et ne compte la retenue qu’à la clôture', async () => {
    const id = await lend({}, { rate: '2' }); // 102 000 en 3 fois
    const october = await prepare('2026-10');
    expect(await rowOf(october, CLERK)).toMatchObject({
      gross: '320000.00',
      net: '286000.00',
    });
    await post(`payroll-periods/${october}/calculate`).expect(201); // un nouveau calcul ne retient pas deux fois
    expect((await rowOf(october, CLERK)).net).toBe('286000.00');
    expect(await loan(id)).toMatchObject({
      repaid: '0.00',
      remaining: '102000.00',
      repayments: [{ month: '2026-10', settled: false }],
    });
    await post(`loans/${id}/cancel`, { reason: 'x' }).expect(409);
    // la retenue prévue n'est plus disponible pour un remboursement direct
    await post(`loans/${id}/repayments`, { ...cash, amount: '68001' }).expect(
      409,
    );
    await close(october);
    expect(await loan(id)).toMatchObject({
      repaid: '34000.00',
      remaining: '68000.00',
    });

    await post(`loans/${id}/defer`, {
      month: '2026-11',
      deferred: true,
    }).expect(204);
    const november = await prepare('2026-11');
    expect((await rowOf(november, CLERK)).net).toBe('320000.00');
    await post(`loans/${id}/repayments`, { ...cash, amount: '50000' }).expect(
      201,
    );
    const december = await prepare('2026-12');
    expect((await rowOf(december, CLERK)).net).toBe('302000.00'); // il ne restait que 18 000
    await close(december);
    const settled = await loan(id);
    expect(settled).toMatchObject({
      status: 'Soldé',
      remaining: '0.00',
      schedule: [],
    });
    const direct = settled.repayments.find((line) => !line.month)!;
    await post(`loan-repayments/${direct.id}/cancel`, {
      reason: 'Chèque refusé',
    }).expect(204);
    expect(await loan(id)).toMatchObject({
      status: 'Versé',
      remaining: '50000.00',
    });
    const withheld = settled.repayments.find((line) => line.month)!;
    await post(`loan-repayments/${withheld.id}/cancel`, { reason: 'x' }).expect(
      404,
    );
  });

  it('suit demande, accord et versement, avec des droits distincts', async () => {
    const request = {
      staffId: GUARD,
      kind: 'Avance',
      amount: '50000',
      months: 1,
      startMonth: todayIso().slice(0, 7),
      reason: 'Santé',
    };
    const clerk = await limited(['staff.read', 'salary.read', 'loans.manage']);
    const { id } = (await post('loans', request, clerk).expect(201)).body as {
      id: string;
    };
    await post(`loans/${id}/approve`, request, clerk).expect(403);
    await post(`loans/${id}/disburse`, cash, clerk).expect(403);
    await post(`loans/${id}/disburse`, cash).expect(409); // pas encore accordé
    await post(`loans/${id}/approve`, { ...request, amount: '40000' }).expect(
      204,
    );
    expect(await loan(id)).toMatchObject({
      status: 'Accordé',
      amount: '40000.00',
      schedule: [{ amount: '40000.00' }],
    });
    await post(`loans/${id}/disburse`, cash).expect(204);
    await post(`loans/${id}/disburse`, cash).expect(409);
    await post(`loans/${id}/cancel`, { reason: 'Saisi par erreur' }).expect(
      204,
    );
    const other = (await post('loans', request).expect(201)).body as {
      id: string;
    };
    await post(`loans/${other.id}/refuse`, {
      reason: 'Caisse insuffisante',
    }).expect(204);
    expect(
      (await get<LoanSummary[]>('loans')).map((row) => row.status).sort(),
    ).toEqual(['Annulé', 'Refusé']);
    const reader = await limited([
      'staff.read',
      'salary.read',
      'payroll.prepare',
    ]);
    await c.api().get('/school/loans').set(c.as(reader)).expect(403);
    await post('payslips/x/payments', { ...cash, amount: '1' }, reader).expect(
      403,
    );
    await post('loans', { ...request, staffId: 'inconnu' }).expect(404);
  });
});
