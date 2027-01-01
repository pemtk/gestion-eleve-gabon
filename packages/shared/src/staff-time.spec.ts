import { describe, expect, it } from 'vitest';
import {
  daysLabel,
  durationLabel,
  leaveDays,
  monthBounds,
  occurrencesOf,
  payableTeacher,
  staffAttendanceSchema,
  teachingSessionSchema,
  teachingTotals,
  type TeachingSession,
} from './index.js';

const session = (over: Partial<TeachingSession> = {}): TeachingSession => ({
  entryId: 'e',
  date: '2027-03-01',
  startTime: '08:00',
  endTime: '10:00',
  minutes: 120,
  className: '6e',
  subject: 'Maths',
  teacherId: 'a',
  teacherName: 'Alice',
  status: null,
  substituteId: null,
  substituteName: null,
  heldOn: null,
  validated: false,
  ...over,
});

describe('présences, heures et congés', () => {
  it('exige les minutes d’un retard et efface celles qui n’ont pas de sens', () => {
    const parse = (mark: object) =>
      staffAttendanceSchema.safeParse({ date: '2027-03-01', marks: [{ staffId: 's', ...mark }] });
    expect(parse({ status: 'Retard' }).success).toBe(false);
    const present = parse({ status: 'Présent', minutes: 10, justified: true });
    expect(present.data?.marks[0]).toMatchObject({ minutes: null, justified: false });
  });

  it('calcule les bornes d’un mois, bissextile compris', () => {
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthBounds('2027-12').to).toBe('2027-12-31');
  });

  it('retrouve les jours d’un créneau hebdomadaire ou daté', () => {
    const month = ['2027-03-01', '2027-03-31'] as const; // le 1er mars 2027 est un lundi
    expect(occurrencesOf({ dayOfWeek: 1, date: null }, ...month)).toHaveLength(5);
    expect(occurrencesOf({ dayOfWeek: 7, date: null }, ...month)[0]).toBe('2027-03-07');
    expect(occurrencesOf({ dayOfWeek: null, date: '2027-04-01' }, ...month)).toEqual([]);
  });

  it('attribue les heures au remplaçant et ignore les cours annulés ou à venir', () => {
    const today = '2027-03-10';
    expect(payableTeacher(session({ status: 'Dispensé' }), today)).toBe('a');
    expect(payableTeacher(session({ status: 'Annulé' }), today)).toBeNull();
    expect(payableTeacher(session({ status: 'Reporté', heldOn: '2027-03-20' }), today)).toBeNull();
    const rows = teachingTotals(
      [
        session({ status: 'Dispensé', validated: true }),
        session({ status: 'Remplacé', substituteId: 'b', substituteName: 'Bob' }),
        session(),
        session({ date: '2027-03-30' }),
      ],
      today,
    );
    expect(rows).toEqual([
      { teacherId: 'a', name: 'Alice', planned: 480, done: 120, validated: 120, toRecord: 1 },
      { teacherId: 'b', name: 'Bob', planned: 0, done: 120, validated: 0, toRecord: 0 },
    ]);
  });

  it('demande un remplaçant ou une date de report', () => {
    const parse = (status: string) =>
      teachingSessionSchema.safeParse({ entryId: 'e', date: '2027-03-01', status }).success;
    expect(parse('Remplacé')).toBe(false);
    expect(parse('Reporté')).toBe(false);
    expect(parse('Annulé')).toBe(true);
  });

  it('ne décompte que les jours travaillés', () => {
    expect(leaveDays('2027-03-01', '2027-03-07', [1, 2, 3, 4, 5])).toBe(5);
    expect(leaveDays('2027-03-06', '2027-03-07', [1, 2, 3, 4, 5, 6])).toBe(1);
  });

  it('écrit les durées en français', () => {
    expect([durationLabel(45), durationLabel(65), durationLabel(120)]).toEqual([
      '45 min',
      '1 h 05',
      '2 h',
    ]);
    expect([daysLabel(2.5), daysLabel(1), daysLabel(-3)]).toEqual([
      '2,5 jours',
      '1 jour',
      '-3 jours',
    ]);
  });
});
