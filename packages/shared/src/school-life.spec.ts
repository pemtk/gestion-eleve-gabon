import { describe, expect, it } from 'vitest';
import { currentTrimester } from './school-life.js';
import { isSuspended, subscriptionStatus } from './subscriptions.js';
import { schoolYearSchema } from './validation.js';

const terms = [
  { name: 'T1', start: '2026-09-07', end: '2026-12-18', coefficient: 1 },
  { name: 'T2', start: '2027-01-05', end: '2027-03-26', coefficient: 1 },
  { name: 'T3', start: '2027-04-12', end: '2027-06-30', coefficient: 1 },
];

describe('trimestre en cours', () => {
  it('suit les dates de l’année, vacances comprises', () => {
    expect(currentTrimester(terms, '2026-08-01')).toBe('T1');
    expect(currentTrimester(terms, '2026-12-28')).toBe('T1');
    expect(currentTrimester(terms, '2027-01-05')).toBe('T2');
    expect(currentTrimester(terms, '2027-07-15')).toBe('T3');
  });
  it('refuse des trimestres qui se chevauchent ou sortent de l’année', () => {
    const year = { label: '2026–2027', start: '2026-09-07', end: '2027-06-30', terms };
    expect(schoolYearSchema.safeParse(year).success).toBe(true);
    const late = [terms[0], { ...terms[1], start: '2026-12-01' }];
    expect(schoolYearSchema.safeParse({ ...year, terms: late }).success).toBe(false);
    expect(schoolYearSchema.safeParse({ ...year, end: '2027-05-30' }).success).toBe(false);
  });
});

describe('abonnement', () => {
  const today = '2027-01-10';
  it('suspend un essai le lendemain de sa fin', () => {
    const trial = { active: true, trial: true, endsOn: '2027-01-10' };
    expect(isSuspended(trial, today)).toBe(false);
    expect(subscriptionStatus(trial, '2027-01-08')).toBe('Essai · 2 j');
    expect(isSuspended(trial, '2027-01-11')).toBe(true);
    expect(subscriptionStatus(trial, '2027-01-11')).toBe('Essai terminé');
  });
  it('signale une échéance payée dépassée sans couper l’école', () => {
    const paid = { active: true, trial: false, endsOn: '2027-01-09' };
    expect(isSuspended(paid, today)).toBe(false);
    expect(subscriptionStatus(paid, today)).toBe('À renouveler');
    expect(subscriptionStatus({ ...paid, active: false }, today)).toBe('Suspendu');
  });
});
