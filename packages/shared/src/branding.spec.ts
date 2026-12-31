import { describe, expect, it } from 'vitest';
import { brandingSchema, suggestedSlug } from './branding.js';

describe('identité de l’école', () => {
  it('propose une adresse de connexion toujours acceptée', () => {
    expect(suggestedSlug('Lycée Léon Mba')).toBe('lycee-leon-mba');
    for (const name of ['Collège d’Émile, annexe n° 2', 'É'.repeat(60)])
      expect(brandingSchema.safeParse({ slug: suggestedSlug(name) }).success).toBe(true);
  });

  it('refuse une adresse de connexion hors du format, mais accepte de ne pas en avoir', () => {
    const ok = (slug: string) => brandingSchema.safeParse({ slug }).success;
    expect(ok('')).toBe(true);
    for (const slug of ['ab', '-abc', 'a/b', 'école']) expect(ok(slug)).toBe(false);
  });
});
