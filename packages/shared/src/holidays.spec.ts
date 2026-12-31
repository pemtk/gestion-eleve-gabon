import { describe, expect, it } from 'vitest';
import { holidayOn, holidaysSchema } from './holidays.js';
import { leaveDays } from './leave.js';

const fixed = { date: '2026-12-01', name: 'Fête nationale', yearly: true };
const once = { date: '2027-03-10', name: 'Fermeture', yearly: false };

describe('jours fériés', () => {
  it('reconnaît une date unique et une date qui revient chaque année', () => {
    const on = (date: string) => holidayOn(date, [fixed, once])?.name ?? null;
    expect(['2026-12-01', '2027-12-01', '2025-12-01'].map(on)).toEqual([
      'Fête nationale',
      'Fête nationale',
      null,
    ]);
    expect(['2027-03-10', '2028-03-10'].map(on)).toEqual(['Fermeture', null]);
  });

  it('ne les décompte pas d’un congé, sauf s’ils tombent un jour non travaillé', () => {
    const weekdays = [1, 2, 3, 4, 5];
    expect(leaveDays('2027-03-08', '2027-03-14', weekdays, [once])).toBe(4);
    const sunday = { ...once, date: '2027-03-14' };
    expect(leaveDays('2027-03-08', '2027-03-14', weekdays, [sunday])).toBe(5);
  });

  it('trie la liste et refuse deux jours à la même date', () => {
    expect(holidaysSchema.parse({ holidays: [once, fixed] }).holidays).toEqual([fixed, once]);
    expect(holidaysSchema.safeParse({ holidays: [once, once] }).success).toBe(false);
  });
});
