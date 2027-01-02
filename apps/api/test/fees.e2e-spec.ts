import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import {
  addDays,
  sumMoney,
  todayIso,
  type FeeAccountRow,
  type FeeStatement,
} from '@sge/shared';
import { client, createApp, reset } from './helpers.js';

/** Frais de scolarité : tarifs, réductions, encaissements, reçus, retards et vue du parent. */
describe('Frais de scolarité (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;
  let kid: string;
  const today = todayIso();
  const past = addDays(today, -30);
  const later = addDays(today, 30);

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  const call = async (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    body: object | undefined,
    status: number,
    token = school,
  ) =>
    (await c.api()[method](path).set(c.as(token)).send(body).expect(status))
      .body;
  const statement = (id = kid): Promise<FeeStatement> =>
    call('get', `/school/fee-accounts/${id}`, undefined, 200);
  const rows = (): Promise<FeeAccountRow[]> =>
    call('get', '/school/fee-accounts', undefined, 200);
  const fee = async (
    label: string,
    amount: string,
    dueOn: string,
    classIds: string[] = [],
  ) =>
    (
      await call(
        'post',
        '/school/fees',
        { label, amount, dueOn, classIds },
        201,
      )
    ).id as string;
  const pay = (amount: string, status = 201, id = kid) =>
    call(
      'post',
      `/school/fee-accounts/${id}/payments`,
      { amount, paidOn: today, method: 'Espèces', payer: 'Ruth' },
      status,
    );

  beforeEach(async () => {
    await reset(app);
    school = await c.token('etablissement');
    kid = (await call('get', '/school/students', undefined, 200)).find(
      (s: { firstName: string }) => s.firstName === 'Aïcha',
    ).id;
  });

  it('un tarif vaut pour l’école ou pour des classes, et suit l’élève qui change de classe', async () => {
    await fee('Inscription', '20000', past);
    await fee('Scolarité 3ème', '50000', later, ['3b']);
    const fourth = await fee('Scolarité 4ème', '45000', later, ['4a']);
    expect((await statement()).balance).toMatchObject({
      due: '70000.00',
      left: '70000.00',
      overdue: '20000.00',
    });
    await call(
      'post',
      '/school/fees',
      { label: 'X', amount: '1', dueOn: later, classIds: ['inconnue'] },
      404,
    );
    // Transfert en 4ème : l'autre tarif s'applique.
    await c
      .api()
      .patch(`/school/students/${kid}`)
      .set(c.as(school))
      .send({ lastName: 'Ondo', firstName: 'Aïcha', classId: '4a' })
      .expect(200);
    expect((await statement()).balance.due).toBe('65000.00');
    await call('delete', `/school/fees/${fourth}`, undefined, 200);
    expect((await statement()).balance.due).toBe('20000.00');
  });

  it('encaisse, numérote les reçus sans trou et refuse tout dépassement, même à plusieurs en même temps', async () => {
    await fee('Inscription', '20000', past);
    await pay('20001', 409);
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        c
          .api()
          .post(`/school/fee-accounts/${kid}/payments`)
          .set(c.as(school))
          .send({ amount: '5000', paidOn: today, method: 'Espèces' }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([
      201, 201, 201, 201, 409, 409,
    ]);
    const { balance, payments, lines } = await statement();
    expect(balance).toMatchObject({ left: '0.00', paid: '20000.00' });
    expect(lines[0]!.state).toBe('Payé');
    expect(payments.map((p) => p.receipt).sort()).toEqual([
      'R-000001',
      'R-000002',
      'R-000003',
      'R-000004',
    ]);
    await pay('1', 409);
  });

  it('une annulation motivée rend la somme due et garde le reçu dans l’historique', async () => {
    await fee('Inscription', '20000', past);
    const { id } = await pay('12000');
    await call(
      'post',
      `/school/fee-payments/${id}/cancel`,
      { reason: '' },
      400,
    );
    await call(
      'post',
      `/school/fee-payments/${id}/cancel`,
      { reason: 'Erreur de saisie' },
      204,
    );
    await call(
      'post',
      `/school/fee-payments/${id}/cancel`,
      { reason: 'x' },
      404,
    );
    const { balance, payments } = await statement();
    expect(balance.left).toBe('20000.00');
    expect(payments[0]).toMatchObject({ cancelReason: 'Erreur de saisie' });
    expect((await pay('1000')).receipt).toBe('R-000002');
    const journal = await call(
      'get',
      `/school/fee-payments?month=${today.slice(0, 7)}`,
      undefined,
      200,
    );
    expect(journal).toHaveLength(2);
    const pdf = await c
      .api()
      .get(`/school/fee-payments/${id}/pdf`)
      .set(c.as(school))
      .expect(200);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('une réduction motivée baisse la somme due, sans dépasser le tarif', async () => {
    const id = await fee('Scolarité', '50000', later);
    const discount = (amount: string, reason: string, status: number) =>
      call(
        'put',
        `/school/fee-accounts/${kid}/discount`,
        { feeId: id, amount, reason },
        status,
      );
    await discount('10000', '', 400);
    await discount('50001', 'Bourse', 409);
    await discount('10000', 'Bourse', 204);
    expect((await statement()).lines[0]).toMatchObject({
      net: '40000.00',
      discountReason: 'Bourse',
    });
    await discount('0', '', 204);
    expect((await statement()).balance.due).toBe('50000.00');
  });

  it('un élève parti doit encore les frais échus avant son départ, pas les suivants', async () => {
    await fee('Inscription', '20000', past);
    await fee('Scolarité T2', '50000', later);
    await rows();
    await call(
      'post',
      `/school/students/${kid}/leave`,
      { leftOn: today, reason: 'Déménagement' },
      201,
    );
    expect((await rows()).find((row) => row.studentId === kid)).toMatchObject({
      gone: true,
      left: '20000.00',
    });
    await pay('20000');
    expect((await rows()).some((row) => row.studentId === kid)).toBe(false);
  });

  it('les impayés d’une année restent dus l’année suivante', async () => {
    await fee('Inscription', '20000', past);
    await pay('5000');
    const year = {
      label: '2027–2028',
      start: '2027-09-06',
      end: '2028-06-30',
      terms: [
        ['2027-09-06', '2027-12-17'],
        ['2028-01-04', '2028-03-24'],
        ['2028-04-10', '2028-06-30'],
      ].map(([start, end], i) => ({
        name: `Trimestre ${i + 1}`,
        start,
        end,
        coefficient: 1,
      })),
    };
    const { id } = await call('put', '/school/years', year, 200);
    await call('post', `/school/years/${id}/activate`, undefined, 201);
    expect((await call('get', '/school/fees', undefined, 200)).fees).toEqual(
      [],
    );
    await fee('Inscription', '25000', later);
    expect((await statement()).balance).toMatchObject({
      due: '45000.00',
      left: '40000.00',
      overdue: '15000.00',
    });
  });

  it('le parent voit le compte de son enfant, reçoit une relance et ouvre ses reçus ; un autre parent, rien', async () => {
    const parent = await c.token('parent');
    await fee('Inscription', '20000', past);
    const { id } = await pay('5000');
    const seen: FeeStatement = await call(
      'get',
      `/me/parent/children/${kid}/fees`,
      undefined,
      200,
      parent,
    );
    expect(seen.balance.left).toBe('15000.00');
    expect(seen.payments[0]).toMatchObject({ author: null, account: '' });
    const all = await rows();
    const sent = await call(
      'post',
      '/school/fee-reminders',
      { studentIds: all.map((row) => row.studentId) },
      201,
    );
    expect(sent.reminded + sent.unreachable).toBe(all.length);
    expect(sent.reminded).toBe(all.filter((row) => row.reachable).length);
    const notices = JSON.stringify(
      await call('get', '/notifications', undefined, 200, parent),
    );
    expect(notices).toContain('Paiement reçu pour Aïcha');
    expect(notices).toContain('en retard pour Aïcha');

    const { url } = await call(
      'get',
      `/me/fee-receipts/${id}/url`,
      undefined,
      200,
      parent,
    );
    await c
      .api()
      .get(url.replace(/^.*\/api/, ''))
      .expect(200);
    const kids = (
      await call('get', '/me/parent/children', undefined, 200, parent)
    ).map((k: { id: string }) => k.id);
    const other = all.find((row) => !kids.includes(row.studentId))!.studentId;
    const foreign = await pay('1000', 201, other);
    await call(
      'get',
      `/me/fee-receipts/${foreign.id}/url`,
      undefined,
      404,
      parent,
    );
    await call(
      'get',
      `/me/parent/children/${other}/fees`,
      undefined,
      404,
      parent,
    );
  });

  it('le total de la liste est la somme des comptes', async () => {
    await fee('Inscription', '20000', past);
    await pay('7500');
    const all = await rows();
    expect(sumMoney(all.map((row) => row.left))).toBe(
      `${all.length * 20000 - 7500}.00`,
    );
  });
});
