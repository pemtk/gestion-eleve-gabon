import { describe, expect, it } from 'vitest';
import { slotsCollide } from './timetable.js';

const weekly = (startTime: string, endTime: string, cancellations: string[] = []) => ({
  dayOfWeek: 1,
  date: null,
  startTime,
  endTime,
  cancellations,
});
// 4 janvier 2027 : un lundi.
const dated = { ...weekly('09:00', '10:00'), dayOfWeek: null, date: '2027-01-04' };

describe('Conflits d’emploi du temps', () => {
  it('deux cours qui se suivent ne se gênent pas, deux cours qui se chevauchent si', () => {
    expect(slotsCollide(weekly('08:00', '10:00'), weekly('10:00', '12:00'))).toBe(false);
    expect(slotsCollide(weekly('08:00', '10:00'), weekly('09:30', '11:00'))).toBe(true);
    expect(
      slotsCollide(weekly('08:00', '10:00'), { ...weekly('08:00', '10:00'), dayOfWeek: 2 }),
    ).toBe(false);
  });

  it('un cours daté gêne le cours hebdomadaire du même jour, sauf s’il est annulé', () => {
    expect(slotsCollide(dated, weekly('08:00', '10:00'))).toBe(true);
    expect(slotsCollide(weekly('08:00', '10:00', ['2027-01-04']), dated)).toBe(false);
  });
});
