import { z } from 'zod';
import { JUSTIFICATIONS } from './validation.js';

/* Absences d'un élève vues par ses parents. */

/** Motif donné par un parent ; l'école décide ensuite de justifier ou non. */
export const absenceReasonSchema = z
  .object({
    reason: z.enum(JUSTIFICATIONS),
    note: z.string().trim().max(300, 'Le message est trop long.').default(''),
  })
  .refine((input) => input.reason !== 'Autre' || input.note, {
    path: ['note'],
    message: 'Précisez le motif.',
  });
/** Journée où l'enfant a été absent ou en retard, vue par son parent. */
export interface ChildAbsence {
  date: string;
  status: 'A' | 'R';
  /** Cours concernés ; vide pour une journée entière. */
  lessons: string[];
  /** Motif retenu par l'école pour tous les cours de la journée. */
  justification: string | null;
  reason: string | null;
  note: string;
}
