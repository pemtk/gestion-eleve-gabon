import { describe, expect, it } from 'vitest';
import {
  loanDeduction,
  loanSchedule,
  loanTerms,
  nextMonth,
  payState,
  withRequired,
} from './index.js';

const plan = { monthly: '33334.00', startMonth: '2026-11', deferredMonths: ['2026-12'] };

describe('avances, prêts et paiements', () => {
  it('répartit le total au franc ; la dernière mensualité prend le reste', () => {
    expect(loanTerms('100000', '0', 3)).toEqual({ total: '100000.00', monthly: '33334.00' });
    expect(loanTerms('100000', '2.5', 1)).toEqual({ total: '102500.00', monthly: '102500.00' });
    expect(loanSchedule(plan, '2026-10', '100000.00')).toEqual([
      { month: '2026-11', amount: '33334.00', deferred: false },
      { month: '2026-12', amount: '0.00', deferred: true },
      { month: '2027-01', amount: '33334.00', deferred: false },
      { month: '2027-02', amount: '33332.00', deferred: false },
    ]);
  });
  it('ne retient jamais plus que le reste, ni avant le premier mois, ni un mois reporté', () => {
    expect(loanDeduction(plan, '2026-10', '500')).toBe('0.00');
    expect(loanDeduction(plan, '2026-12', '500')).toBe('0.00');
    expect(loanDeduction(plan, '2027-01', '500')).toBe('500.00');
    expect(loanDeduction(plan, '2027-01', '0')).toBe('0.00');
    expect(nextMonth('2026-12')).toBe('2027-01');
  });
  it('distingue dû, payé en partie et payé', () => {
    expect([payState('100', '0'), payState('100', '99.99'), payState('100.00', '100')]).toEqual([
      'À payer',
      'Payé en partie',
      'Payé',
    ]);
  });
  it('ajoute les droits supposés par le droit de payer', () => {
    expect(withRequired(['payments.write'])).toEqual([
      'staff.read',
      'salary.read',
      'payroll.prepare',
      'payments.write',
      'loans.manage',
    ]);
  });
});
