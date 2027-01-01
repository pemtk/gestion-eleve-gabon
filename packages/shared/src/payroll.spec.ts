import { describe, expect, it } from 'vitest';
import {
  calculatePay,
  fromCents,
  payBreakdown,
  payItemSchema,
  payLineDetail,
  toCents,
  type PayInput,
  type PayRule,
} from './index.js';

const rule = (over: Partial<PayRule>): PayRule => ({
  name: 'Rubrique',
  kind: 'Retenue',
  method: 'Montant',
  amount: null,
  rate: null,
  employerRate: null,
  ceiling: null,
  taxable: true,
  brackets: [],
  ...over,
});
const pay = (over: Partial<PayInput> = {}) =>
  calculatePay({
    baseSalary: '200000',
    hourlyRate: null,
    minutes: 0,
    unpaidDays: 0,
    dayDivisor: null,
    rules: [],
    adjustments: [],
    ...over,
  });

// Tous les taux de ce fichier sont fictifs : ils ne servent qu'à vérifier l'arithmétique.
describe('calcul de la paie', () => {
  it('garde des montants exacts', () => {
    expect(fromCents(toCents('185000.5'))).toBe('185000.50');
    expect(fromCents(toCents('-0.05'))).toBe('-0.05');
    expect(fromCents(toCents('999999999999.99') + 1n)).toBe('1000000000000.00');
  });

  it('additionne primes, cotisations plafonnées, impôt et retenues', () => {
    const result = pay({
      rules: [
        rule({ name: 'Transport', kind: 'Prime ou indemnité', amount: '15000', taxable: false }),
        rule({ name: 'Ancienneté', kind: 'Prime ou indemnité', method: 'Taux', rate: '5' }),
        rule({
          name: 'Caisse',
          kind: 'Cotisation',
          method: 'Taux',
          rate: '3',
          employerRate: '10',
          ceiling: '100000',
        }),
        rule({ name: 'Impôt', kind: 'Impôt', method: 'Taux', rate: '10' }),
        rule({ name: 'Cantine', amount: '5000' }),
      ],
      adjustments: [{ label: 'Rappel', gain: true, taxable: true, amount: '1000' }],
    });
    // brut : 200 000 + 15 000 + 10 000 + 1 000 ; base soumise : 211 000
    expect(result).toMatchObject({
      gross: '226000.00',
      taxableBase: '211000.00',
      employer: '10000.00',
    });
    // 3 000 de cotisation, 10 % de 208 000, 5 000 de cantine
    expect(result.deductions).toBe('28800.00');
    expect(result.net).toBe('197200.00');
  });

  it('applique un barème tranche par tranche', () => {
    const tax = (baseSalary: string) =>
      pay({
        baseSalary,
        rules: [
          rule({
            kind: 'Impôt',
            method: 'Barème',
            brackets: [
              { upTo: '50000', rate: '0' },
              { upTo: '150000', rate: '10' },
              { upTo: null, rate: '20' },
            ],
          }),
        ],
      }).deductions;
    expect([tax('40000'), tax('50000'), tax('150000'), tax('200000')]).toEqual([
      '0.00',
      '0.00',
      '10000.00',
      '20000.00',
    ]);
  });

  it('paie les heures à la minute, arrondies au franc', () => {
    expect(pay({ baseSalary: null, hourlyRate: '3500', minutes: 95 }).net).toBe('5542.00');
    expect(pay({ hourlyRate: '3500', minutes: 120 }).gross).toBe('207000.00');
  });

  it('retire les absences seulement si l’école a fixé le nombre de jours payés', () => {
    expect(pay({ unpaidDays: 3 }).gross).toBe('200000.00');
    expect(pay({ unpaidDays: 3, dayDivisor: 30 }).gross).toBe('180000.00');
    expect(pay({ unpaidDays: 40, dayDivisor: 30 }).gross).toBe('0.00');
  });

  it('refuse une rubrique incomplète ou un barème désordonné', () => {
    const ok = (item: object) =>
      payItemSchema.safeParse({ name: 'X', kind: 'Impôt', ...item }).success;
    expect(ok({ method: 'Taux' })).toBe(false);
    expect(ok({ method: 'Taux', rate: '101' })).toBe(false);
    expect(ok({ method: 'Barème', brackets: [{ upTo: '100', rate: '1' }] })).toBe(false);
    expect(
      ok({
        method: 'Barème',
        brackets: [{ upTo: '200', rate: '1' }, { upTo: '100', rate: '1' }, { rate: '2' }],
      }),
    ).toBe(false);
    expect(ok({ method: 'Barème', brackets: [{ upTo: '100', rate: '1' }, { rate: '2' }] })).toBe(
      true,
    );
    expect(ok({ method: 'Montant', amount: '1', everyone: false })).toBe(false);
  });
});

describe('lecture du bulletin', () => {
  const line = (group: 'Gains' | 'Cotisations' | 'Impôts', amount: string) => ({
    group,
    label: 'x',
    base: null,
    rate: null,
    amount,
  });
  it('explique le calcul d’une ligne en clair', () => {
    const plain = (base: string | null, rate: string | null) =>
      payLineDetail({ base, rate }).replace(/\s/g, ' ');
    expect(plain('267500.00', '3,5 %')).toBe('3,5 % de 267 500 FCFA');
    expect(plain('3500.00', '4 h 30')).toBe('4 h 30 × 3 500 FCFA');
    expect(plain('258137.00', 'barème')).toBe('Barème appliqué à 258 137 FCFA');
    expect(plain(null, null)).toBe('');
  });
  it('répartit le brut entre le net et les retraits, sans division par zéro', () => {
    const lines = [
      line('Gains', '1000.00'),
      line('Cotisations', '-50.00'),
      line('Impôts', '-50.00'),
    ];
    expect(payBreakdown({ lines, gross: '1000.00', net: '900.00' })).toEqual({
      withheld: [
        { label: 'Cotisations', amount: '50.00', share: 5 },
        { label: 'Impôts', amount: '50.00', share: 5 },
      ],
      net: { amount: '900.00', share: 90 },
    });
    expect(payBreakdown({ lines: [], gross: '0.00', net: '0.00' }).net.share).toBe(0);
  });
});
