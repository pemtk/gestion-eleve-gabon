import { z } from 'zod';
import { TRIMESTERS, type Trimester } from './school-life.js';

/* Moyennes, coefficients et bulletins scolaires : les mêmes calculs pour l'école, l'élève, le parent et le PDF. */

export const TRIMESTER_LABELS: Record<Trimester, string> = {
  T1: '1er trimestre',
  T2: '2ème trimestre',
  T3: '3ème trimestre',
};
export const trimesterLabel = (trimester: string) =>
  TRIMESTER_LABELS[trimester as Trimester] ?? trimester;

export const MAX_COEFFICIENT = 20;

/** Arrondi au centième, comme sur un bulletin (le petit ajout évite 12,345 compté 12,34). */
export const roundAverage = (value: number) => Math.round(value * 100 + 1e-7) / 100;
/** « 12,50 » : deux décimales sur un bulletin. */
export const formatAverage = (value: number | null) =>
  value === null ? '–' : value.toFixed(2).replace('.', ',');

/** Moyenne pondérée, au centième ; null sans aucune valeur. */
export function weightedAverage(
  items: readonly { value: number; coefficient: number }[],
): number | null {
  const weight = items.reduce((sum, item) => sum + item.coefficient, 0);
  if (!weight) return null;
  return roundAverage(items.reduce((sum, item) => sum + item.value * item.coefficient, 0) / weight);
}

/** Rang d'une moyenne dans la classe ; deux moyennes égales ont le même rang et le suivant est sauté (1, 2, 2, 4). */
export const rankOf = (value: number, all: readonly number[]) =>
  1 + all.filter((other) => other > value).length;
export const rankLabel = (rank: number, ties = false) =>
  `${rank === 1 ? '1er' : `${rank}ème`}${ties ? ' ex æquo' : ''}`;

/** Coefficient d'une matière : celui de la classe, sinon celui de l'école, sinon 1. */
export const coefficientOf = (school: number | null | undefined, own: number | null | undefined) =>
  own ?? school ?? 1;

const coefficient = z
  .number({ error: 'Écrivez un nombre entier.' })
  .int('Écrivez un nombre entier.')
  .min(1, 'Le coefficient va de 1 à 20.')
  .max(MAX_COEFFICIENT, 'Le coefficient va de 1 à 20.');

/** Coefficients de l'école (sans classe) ou d'une classe ; null = retour à la valeur par défaut. */
export const coefficientsSchema = z.object({
  classId: z.string().min(1).nullable(),
  coefficients: z
    .array(
      z.object({
        subject: z.string().trim().min(1).max(80),
        coefficient: coefficient.nullable(),
      }),
    )
    .max(100),
});
export type CoefficientsInput = z.infer<typeof coefficientsSchema>;

/** Une matière dans l'écran des coefficients. */
export interface SubjectCoefficients {
  subject: string;
  /** Valeur de l'école ; null = 1 par défaut. */
  school: number | null;
  /** Valeurs propres à une classe. */
  classes: Record<string, number>;
  /** Classes où cette matière est enseignée ou notée. */
  taughtIn: string[];
}

export const MAX_REMARK = 200;
export const MAX_APPRECIATION = 400;
const period = {
  year: z.string().min(1, 'Activez d’abord une année scolaire.').max(40),
  trimester: z.enum(TRIMESTERS),
};
export const appreciationSchema = z.object({
  ...period,
  text: z.string().trim().max(MAX_APPRECIATION, 'L’appréciation compte 400 caractères au maximum.'),
});
export const publishReportCardsSchema = z.object({ ...period, classId: z.string().min(1) });
/** Appréciations d'un enseignant pour sa matière, sur le trimestre ; une chaîne vide efface. */
export const subjectRemarksSchema = z.object({
  classId: z.string().min(1),
  subject: z.string().min(1),
  trimester: z.enum(TRIMESTERS),
  remarks: z
    .array(
      z.object({
        studentId: z.string().min(1),
        text: z
          .string()
          .trim()
          .max(MAX_REMARK, 'Une appréciation compte 200 caractères au maximum.'),
      }),
    )
    .max(200),
});

/** Une ligne du bulletin. */
export interface ReportCardSubject {
  subject: string;
  teacher: string;
  coefficient: number;
  average: number;
  rank: number;
  classAverage: number;
  lowest: number;
  highest: number;
  remark: string;
}

/** Contenu complet d'un bulletin ; figé à la publication. */
export interface ReportCardContent {
  student: string;
  number: string;
  birth: string;
  className: string;
  year: string;
  trimester: string;
  subjects: ReportCardSubject[];
  average: number;
  rank: number;
  tied: boolean;
  /** Élèves de la classe qui ont une moyenne. */
  ranked: number;
  classAverage: number;
  lowest: number;
  highest: number;
  /** Relevé de l'appel sur la période ; null si les dates du trimestre ne sont pas connues. */
  attendance: { absences: number; unjustified: number; late: number } | null;
  /** Moyennes des trimestres et de l'année, au dernier trimestre seulement. */
  yearly: { terms: { trimester: string; average: number }[]; average: number } | null;
  appreciation: string;
}

export type ReportCardStatus = 'Sans note' | 'À publier' | 'Publié' | 'À republier';

/** Ligne de la page « Bulletins ». */
export interface ReportCardRow {
  studentId: string;
  name: string;
  number: string;
  average: number | null;
  rank: number | null;
  subjects: number;
  appreciation: string;
  status: ReportCardStatus;
  publishedAt: string | null;
}

/** Bulletin publié, tel que le voient l'élève et ses parents. */
export interface PublishedReportCard {
  id: string;
  year: string;
  trimester: string;
  average: number;
  rank: number;
  ranked: number;
  publishedAt: string;
}
