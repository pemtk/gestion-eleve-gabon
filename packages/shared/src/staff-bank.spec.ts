import { describe, expect, it } from 'vitest';
import { bankDetailsSchema, groupNumber, maskNumber } from './staff-bank.js';

const parse = (number: string) =>
  bankDetailsSchema.safeParse({
    kind: 'Compte bancaire',
    institution: 'Banque',
    holder: 'Judith Ngaïssona',
    number,
  });

describe('coordonnées bancaires', () => {
  it('retire les espaces et refuse un numéro impossible', () => {
    expect(parse('cf42 2000-1000.0112').data?.number).toBe('CF42200010000112');
    expect(parse('+236 70 12 34 56').data?.number).toBe('+23670123456');
    expect(['12345', 'compte n°12', ''].map((n) => parse(n).success)).toEqual([
      false,
      false,
      false,
    ]);
  });
  it('masque ou regroupe un numéro', () => {
    expect(maskNumber('CF42200010000112')).toBe('•••• 0112');
    expect(groupNumber('CF42200010000112')).toBe('CF42 2000 1000 0112');
  });
});
