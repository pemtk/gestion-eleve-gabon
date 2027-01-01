import { describe, expect, it } from 'vitest';
import {
  canOpenPage,
  FULL_SCHOOL_ACCESS,
  SCHOOL_PROFILES,
  schoolAccessSchema,
  withRequired,
} from './school-access.js';

describe('droits de l’espace établissement', () => {
  it('ajoute les droits supposés par ceux qui sont choisis', () => {
    expect(withRequired(['contracts.write'])).toEqual([
      'staff.read',
      'salary.read',
      'contracts.write',
    ]);
    for (const preset of Object.values(SCHOOL_PROFILES))
      expect(withRequired(preset)).toEqual(preset);
  });

  it('un accès de campus ne porte que sur le personnel', () => {
    const ok = (access: object) => schoolAccessSchema.safeParse(access).success;
    expect(ok({ profile: 'Censeur', permissions: [] })).toBe(false);
    expect(ok({ profile: 'Responsable de campus', permissions: ['staff.read'] })).toBe(false);
    expect(
      ok({ profile: 'Responsable de campus', permissions: ['staff.write'], campusId: 'c1' }),
    ).toBe(true);
    expect(ok({ profile: 'Censeur', permissions: ['studies'], campusId: 'c1' })).toBe(false);
    expect(ok({ profile: 'Directeur général', campusId: 'c1' })).toBe(false);
  });

  it('une page sans droit associé est réservée à la direction', () => {
    const accountant = {
      full: false,
      permissions: [...SCHOOL_PROFILES.Comptable],
      campusId: null,
    };
    expect(canOpenPage(accountant, '/ecole/personnel')).toBe(true);
    expect(canOpenPage(accountant, '/ecole/vie-scolaire')).toBe(false);
    expect(canOpenPage(accountant, '/ecole')).toBe(false);
    expect(canOpenPage(FULL_SCHOOL_ACCESS, '/ecole/vie-scolaire')).toBe(true);
  });
});
