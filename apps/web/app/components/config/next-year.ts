import type { Year, YearDraft } from './types';

const plusOneYear = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;
const TERMS = ['Trimestre 1', 'Trimestre 2', 'Trimestre 3'];

/** Proposition pour une nouvelle année : les dates de la plus récente, décalées d'un an (à corriger avant d'enregistrer). */
export function nextYear(latest: Year | undefined): YearDraft {
  if (!latest)
    return {
      label: '',
      start: '',
      end: '',
      terms: TERMS.map((name) => ({ name, start: '', end: '', coefficient: 1 })),
    };
  return {
    label: latest.label.replace(/\d{4}/g, (year) => String(Number(year) + 1)),
    start: plusOneYear(latest.start),
    end: plusOneYear(latest.end),
    terms: latest.terms.map((term) => ({
      ...term,
      start: plusOneYear(term.start),
      end: plusOneYear(term.end),
    })),
  };
}
