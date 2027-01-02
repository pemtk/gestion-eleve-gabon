import { describe, expect, it } from 'vitest';
import {
  formatRecoveryCode,
  isAppCode,
  twoStepCodeBodySchema,
  twoStepLoginSchema,
} from './index.js';

describe('connexion en deux étapes', () => {
  it('accepte le code de l’application avec ou sans espace', () => {
    expect(twoStepCodeBodySchema.parse({ code: '123 456' }).code).toBe('123456');
    expect(isAppCode('123 456')).toBe(true);
    expect(isAppCode('ABCDE-FGH23')).toBe(false);
  });

  it('accepte un code de secours tel qu’il est affiché, en minuscules aussi', () => {
    const shown = formatRecoveryCode('ABCDEFGH23');
    expect(shown).toBe('ABCDE-FGH23');
    expect(twoStepCodeBodySchema.parse({ code: shown.toLowerCase() }).code).toBe('ABCDEFGH23');
  });

  it('refuse un code incomplet ou une connexion sans preuve de la première étape', () => {
    expect(twoStepCodeBodySchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(twoStepLoginSchema.safeParse({ code: '123456' }).success).toBe(false);
  });
});
