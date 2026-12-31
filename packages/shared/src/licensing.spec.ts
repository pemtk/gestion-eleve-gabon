import { describe, expect, it } from 'vitest';
import {
  licenseInputSchema,
  licenseNotice,
  licenseState,
  pageInLicense,
  type LicensePayload,
} from './licensing.js';

const license: LicensePayload = {
  v: 1,
  id: 'l1',
  issuedAt: '2026-01-01T00:00:00.000Z',
  client: 'Lycée Léon Mba',
  installationId: 'b0a7c0de-0000-4000-8000-000000000001',
  startsAt: '2026-01-10',
  expiresAt: '2026-12-31',
  graceDays: 10,
  maxUsers: 20,
  modules: ['personnel'],
  maxVersion: 1,
};
const on = (today: string, version = '1.4.0') => licenseState(license, today, version);

describe('licence d’une installation', () => {
  it('ouvre l’écriture du premier jour à la fin du délai de grâce, jamais au-delà', () => {
    expect(licenseState(null, '2026-05-01')).toMatchObject({ status: 'Absente', writable: false });
    expect(on('2026-01-09')).toMatchObject({ status: 'En attente', writable: false });
    expect(on('2026-01-10')).toMatchObject({ status: 'Active', writable: true });
    expect(on('2026-12-31')).toMatchObject({ status: 'Active', writable: true, daysLeft: 0 });
    expect(on('2027-01-10')).toMatchObject({ status: 'À renouveler', writable: true });
    expect(on('2027-01-11')).toMatchObject({ status: 'Expirée', writable: false });
  });

  it('ne couvre que les versions autorisées', () => {
    expect(on('2026-05-01', '2.0.0')).toMatchObject({ versionTooRecent: true, writable: false });
    expect(licenseState({ ...license, maxVersion: null }, '2026-05-01', '9.0.0').writable).toBe(
      true,
    );
  });

  it('prévient la direction avant le blocage, et tout le monde pendant', () => {
    const notice = (today: string, manager: boolean) => licenseNotice(on(today), license, manager);
    expect(notice('2026-11-30', true)).toBeNull();
    expect(notice('2026-12-01', true)).toContain('expire le 31 décembre 2026');
    expect(notice('2026-12-01', false)).toBeNull();
    expect(notice('2027-01-09', true)).toContain('Encore 1 jour avant');
    expect(notice('2027-01-10', true)).toContain('Dernier jour');
    expect(notice('2027-01-11', false)).toContain('consultation seule');
  });

  it('retire du menu les pages des modules non compris', () => {
    expect(pageInLicense('/ecole/personnel', ['personnel'])).toBe(true);
    expect(pageInLicense('/ecole/paie', ['personnel'])).toBe(false);
    expect(pageInLicense('/ecole/recrutement', ['personnel'])).toBe(false);
    for (const page of ['/ecole', '/ecole/configuration?tab=classes', '/ecole/mon-dossier'])
      expect(pageInLicense(page, [])).toBe(true);
  });

  it('refuse des dates inversées et une paie sans le module Personnel', () => {
    const ok = (change: object) => licenseInputSchema.safeParse({ ...license, ...change }).success;
    expect(ok({})).toBe(true);
    expect(ok({ expiresAt: '2026-01-10' })).toBe(false);
    expect(ok({ modules: ['paie'] })).toBe(false);
    expect(ok({ installationId: 'abc' })).toBe(false);
  });
});
