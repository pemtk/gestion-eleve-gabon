import { describe, expect, it } from 'vitest';
import {
  applicationDecisionSchema,
  applicationInputSchema,
  isOpenApplication,
} from './recruitment.js';

describe('recrutement', () => {
  const person = { firstName: 'Awa', lastName: 'Zouma', receivedOn: '2027-01-04' };

  it('demande un moyen de joindre la personne', () => {
    expect(applicationInputSchema.safeParse(person).success).toBe(false);
    expect(applicationInputSchema.safeParse({ ...person, email: 'awa@example.com' }).success).toBe(
      true,
    );
  });

  it('un refus porte toujours un motif, et l’embauche ne se décide pas ici', () => {
    const ok = (body: object) => applicationDecisionSchema.safeParse(body).success;
    expect(ok({ status: 'Refusée', note: ' ' })).toBe(false);
    expect(ok({ status: 'Refusée', note: 'Diplôme manquant' })).toBe(true);
    expect(ok({ status: 'Retenue' })).toBe(true);
    expect(ok({ status: 'Embauchée' })).toBe(false);
    expect(isOpenApplication('Retenue')).toBe(true);
    expect(isOpenApplication('Embauchée')).toBe(false);
  });
});
