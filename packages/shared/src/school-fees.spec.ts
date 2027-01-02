import { describe, expect, it } from 'vitest';
import { feeDiscountSchema, settleCharges, type Charge } from './school-fees.js';

const charge = (feeId: string, dueOn: string, amount: string, discount = '0'): Charge => ({
  feeId,
  year: '2026–2027',
  label: feeId,
  dueOn,
  amount,
  discount,
  discountReason: '',
});
const charges = [
  charge('t2', '2027-01-15', '50000'),
  charge('inscription', '2026-09-10', '20000'),
  charge('t1', '2026-10-15', '50000', '10000'),
];

describe('frais de scolarité', () => {
  it('les versements règlent d’abord les frais les plus anciens', () => {
    const { lines, balance } = settleCharges(charges, '45000', '2026-12-01');
    expect(lines.map((line) => [line.feeId, line.left, line.state])).toEqual([
      ['inscription', '0.00', 'Payé'],
      ['t1', '15000.00', 'En retard'],
      ['t2', '50000.00', 'À payer'],
    ]);
    expect(balance).toEqual({
      due: '110000.00',
      paid: '45000',
      left: '65000.00',
      overdue: '15000.00',
      credit: '0.00',
    });
  });
  it('le jour de l’échéance n’est pas encore un retard', () => {
    expect(settleCharges(charges, '60000', '2027-01-15').balance.overdue).toBe('0.00');
    expect(settleCharges(charges, '60000', '2027-01-16').balance.overdue).toBe('50000.00');
  });
  it('une réduction plus forte que le frais ne crée pas de dette négative, un trop-versé est signalé', () => {
    const { balance } = settleCharges(
      [charge('a', '2026-09-10', '5000', '8000')],
      '1000.50',
      '2026-09-01',
    );
    expect(balance).toMatchObject({ due: '0.00', left: '0.00', credit: '1000.50' });
  });
  it('une réduction demande un motif, sauf pour la retirer', () => {
    const parse = (amount: string, reason: string) =>
      feeDiscountSchema.safeParse({ feeId: 'a', amount, reason }).success;
    expect([parse('100', ''), parse('100', 'Bourse'), parse('0', '')]).toEqual([false, true, true]);
  });
});
