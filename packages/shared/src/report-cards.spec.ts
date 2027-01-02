import { describe, expect, it } from 'vitest';
import {
  coefficientOf,
  coefficientsSchema,
  formatAverage,
  rankLabel,
  rankOf,
  weightedAverage,
} from './report-cards.js';

describe('moyennes et rangs', () => {
  it('pondère et arrondit au centième', () => {
    expect(
      weightedAverage([
        { value: 12, coefficient: 4 },
        { value: 9.5, coefficient: 2 },
        { value: 15, coefficient: 1 },
      ]),
    ).toBe(11.71);
    expect(weightedAverage([{ value: 12.345, coefficient: 1 }])).toBe(12.35);
    expect(weightedAverage([])).toBeNull();
    expect(formatAverage(12.5)).toBe('12,50');
  });
  it('les ex æquo partagent leur rang et le suivant est sauté', () => {
    const all = [15, 12, 12, 9];
    expect(all.map((value) => rankOf(value, all))).toEqual([1, 2, 2, 4]);
    expect(rankLabel(1)).toBe('1er');
    expect(rankLabel(2, true)).toBe('2ème ex æquo');
  });
  it('le coefficient de la classe passe avant celui de l’école', () => {
    expect(coefficientOf(3, 5)).toBe(5);
    expect(coefficientOf(3, null)).toBe(3);
    expect(coefficientOf(null, undefined)).toBe(1);
  });
  it('refuse un coefficient nul, décimal ou trop grand', () => {
    const parse = (coefficient: number | null) =>
      coefficientsSchema.safeParse({
        classId: null,
        coefficients: [{ subject: 'Maths', coefficient }],
      }).success;
    expect([0, 1.5, 21].map(parse)).toEqual([false, false, false]);
    expect([1, 20, null].map(parse)).toEqual([true, true, true]);
  });
});
