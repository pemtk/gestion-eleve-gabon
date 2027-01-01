import { describe, expect, it } from 'vitest';
import { base32, codeAt, matchingStep, stepOf } from './totp.js';

const secret = Buffer.from('12345678901234567890');

describe('codes de l’application d’authentification', () => {
  it('suit les exemples de la RFC 6238 (6 derniers chiffres)', () => {
    expect(codeAt(secret, stepOf(59_000))).toBe('287082');
    expect(codeAt(secret, stepOf(1_111_111_109_000))).toBe('081804');
    expect(codeAt(secret, stepOf(20_000_000_000_000))).toBe('353130');
  });

  it('écrit la clé en base 32', () => {
    expect(base32(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });

  it('tolère 30 secondes d’écart, pas davantage, et ne rejoue jamais un code', () => {
    const now = 1_111_111_109_000;
    const code = codeAt(secret, stepOf(now));
    expect(matchingStep(secret, code, 0, now + 30_000)).toBe(stepOf(now));
    expect(matchingStep(secret, code, 0, now + 90_000)).toBeNull();
    expect(matchingStep(secret, code, stepOf(now), now)).toBeNull();
  });
});
