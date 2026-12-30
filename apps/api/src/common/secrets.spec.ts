import { afterEach, describe, expect, it, vi } from 'vitest';
import { requiredSecret } from './secrets.js';

describe('Clés secrètes', () => {
  afterEach(() => vi.unstubAllEnvs());
  const inProduction = (value: string) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('JWT_SECRET', value);
    return () => requiredSecret('JWT_SECRET');
  };

  it('refuse en production une clé absente, trop courte ou d’exemple', () => {
    expect(inProduction('')).toThrow(/obligatoire/);
    expect(inProduction('courte')).toThrow(/pas sûr/);
    expect(inProduction('change-me-in-production-0123456789')).toThrow(
      /pas sûr/,
    );
  });

  it('accepte une clé aléatoire', () => {
    const key = 'a1b2c3d4'.repeat(8);
    expect(inProduction(key)()).toBe(key);
  });

  it('prend la première clé renseignée et reste souple en développement', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('JWT_SECRET', '');
    expect(requiredSecret('JWT_SECRET')).toBeTruthy();
    vi.stubEnv('JWT_SECRET', 'locale');
    expect(requiredSecret('FILES_SIGNING_SECRET', 'JWT_SECRET')).toBe('locale');
  });
});
