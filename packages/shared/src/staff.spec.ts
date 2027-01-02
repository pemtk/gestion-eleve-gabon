import { describe, expect, it } from 'vitest';
import { todayIso } from './format.js';
import {
  addDays,
  contractInputSchema,
  contractNeedsAction,
  contractState,
  formatMoney,
} from './staff.js';

const base = {
  signedOn: '2026-01-01',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  terminatedOn: null,
};

describe('contractState', () => {
  it('suit les dates du contrat', () => {
    expect(contractState(base, '2026-06-01')).toBe('En cours');
    expect(contractState(base, '2026-12-01')).toBe('Expire bientôt');
    expect(contractState(base, '2026-12-01', 10)).toBe('En cours');
    expect(contractState(base, '2026-12-31')).toBe('Expire bientôt');
    expect(contractState(base, '2027-01-01')).toBe('Expiré');
    expect(contractState(base, '2025-12-01')).toBe('À venir');
    expect(contractState({ ...base, signedOn: null }, '2026-06-01')).toBe(
      'En attente de signature',
    );
  });

  it('une rupture ne prend effet qu’à sa date', () => {
    const ended = { ...base, terminatedOn: '2026-06-15' };
    expect(contractState(ended, '2026-06-01')).toBe('Expire bientôt');
    expect(contractState(ended, '2026-06-15')).toBe('Rompu');
  });

  it('un contrat renouvelé ne demande plus d’action', () => {
    expect(contractNeedsAction('Expire bientôt', false)).toBe(true);
    expect(contractNeedsAction('Expiré', true)).toBe(false);
    expect(contractNeedsAction('En cours', false)).toBe(false);
  });
});

describe('contractInputSchema', () => {
  const input = {
    type: 'CDD',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    payMode: 'Mensuel',
    baseSalary: '185000',
  };
  const ok = (change: object) => contractInputSchema.safeParse({ ...input, ...change }).success;

  it('vérifie les dates et la rémunération selon le type', () => {
    expect(ok({})).toBe(true);
    expect(ok({ endDate: null })).toBe(false);
    expect(ok({ endDate: '2025-12-31' })).toBe(false);
    expect(ok({ type: 'CDI' })).toBe(false);
    expect(ok({ type: 'CDI', endDate: null })).toBe(true);
    expect(ok({ payMode: 'Horaire' })).toBe(false);
    expect(ok({ payMode: 'Mixte', hourlyRate: '2500.50' })).toBe(true);
    expect(ok({ baseSalary: '0' })).toBe(false);
    expect(ok({ baseSalary: '1e5' })).toBe(false);
  });
});

describe('dates et montants', () => {
  it('compte en jours calendaires et à l’heure locale (UTC+1)', () => {
    expect(addDays('2026-12-15', 30)).toBe('2027-01-14');
    expect(todayIso(new Date('2026-12-30T23:30:00Z'))).toBe('2026-12-31');
  });

  it('formate un montant exact', () => {
    expect(formatMoney('185000.00')).toBe('185\u00a0000\u00a0FCFA');
    expect(formatMoney('2500.50')).toBe('2\u00a0500,50\u00a0FCFA');
  });
});
