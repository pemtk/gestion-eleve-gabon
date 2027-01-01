import { z } from 'zod';
import { todayIso } from './staff.js';
import { phoneInputSchema, taskInputSchema } from './validation.js';

/* Vie courante de l'école : trimestre en cours, modification et départ d'un élève ou d'un enseignant, correction d'une tâche. */

export const TRIMESTERS = ['T1', 'T2', 'T3'] as const;
export type Trimester = (typeof TRIMESTERS)[number];

/** Trimestre en cours : le dernier commencé à cette date (les vacances appartiennent au trimestre qui vient de finir). */
export function currentTrimester(
  terms: readonly { start: string }[],
  today = todayIso(),
): Trimester {
  const started = terms.filter((term) => term.start <= today).length;
  return TRIMESTERS[Math.min(Math.max(started, 1), TRIMESTERS.length) - 1]!;
}

const notFuture = (message: string) =>
  z.iso.date('Date invalide.').refine((day) => day <= todayIso(), message);

export const DEPARTURE_REASONS = [
  'Changement d’école',
  'Fin de scolarité',
  'Déménagement',
  'Abandon',
  'Autre',
] as const;

/** Modification de la fiche d'un élève : identité, téléphone, classe (un changement de classe est un transfert). */
export const studentUpdateSchema = z.object({
  lastName: z.string().trim().min(1, 'Le nom est obligatoire.'),
  firstName: z.string().trim().min(1, 'Le prénom est obligatoire.'),
  phone: phoneInputSchema,
  classId: z.string().min(1),
});
export const studentDepartureSchema = z.object({
  leftOn: notFuture('La date de départ ne peut pas être à venir.'),
  reason: z.enum(DEPARTURE_REASONS),
});
export const studentReturnSchema = z.object({ classId: z.string().min(1) });

export const teacherUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Le nom est obligatoire.'),
  phone: phoneInputSchema,
});
export const teacherDepartureSchema = z.object({
  leftOn: notFuture('La date de départ ne peut pas être à venir.'),
});

/** Ce qu'un enseignant peut corriger dans une tâche déjà publiée (ni la classe, ni la matière, ni le type). */
export const taskUpdateSchema = taskInputSchema
  .pick({ title: true, due: true })
  .extend({ description: z.string().max(5000) });
export type TaskUpdate = z.infer<typeof taskUpdateSchema>;

/** Cours où faire l'appel : une ligne par cours de l'enseignant ce jour-là, dans cette classe. */
export interface RollLesson {
  /** « 08:00 – 10:00 » ; vide = appel de la journée. */
  lesson: string;
  subject: string;
  /** L'appel de ce cours est déjà enregistré. */
  done: boolean;
}
