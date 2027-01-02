import { z } from 'zod';

/* ===================== Emplois du temps ===================== */

/** Jours de la semaine scolaire (1 = lundi … 7 = dimanche, norme ISO). */
export const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Lundi',
  2: 'Mardi',
  3: 'Mercredi',
  4: 'Jeudi',
  5: 'Vendredi',
  6: 'Samedi',
  7: 'Dimanche',
};
export const WEEKDAY_SHORT: Record<number, string> = {
  1: 'lun.',
  2: 'mar.',
  3: 'mer.',
  4: 'jeu.',
  5: 'ven.',
  6: 'sam.',
  7: 'dim.',
};
/** Jours affichés dans les grilles : lundi au samedi (dimanche rarement travaillé, mais accepté à la saisie). */
export const SCHOOL_DAYS = [1, 2, 3, 4, 5, 6] as const;

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure attendue au format HH:MM');
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue (AAAA-MM-JJ)');

/**
 * Créneau d'emploi du temps. Deux natures :
 *  - récurrent : `dayOfWeek` renseigné (1–7), le créneau revient chaque semaine ;
 *  - exceptionnel : `date` renseignée, le créneau n'existe que ce jour-là.
 * Exactement l'un des deux est exigé.
 */
export const timetableEntrySchema = z
  .object({
    subject: z.string().trim().min(1, 'Matière obligatoire'),
    teacherId: z.string().nullish(),
    dayOfWeek: z.number().int().min(1).max(7).nullish(),
    date: dateSchema.nullish(),
    startTime: timeSchema,
    endTime: timeSchema,
    room: z.string().trim().nullish(),
    /** Enregistrer malgré un conflit d'horaire signalé. */
    force: z.boolean().optional(),
  })
  .refine(
    (v) => (v.dayOfWeek == null) !== (v.date == null || v.date === ''),
    'Le créneau est soit hebdomadaire (jour de la semaine), soit exceptionnel (date), pas les deux.',
  )
  .refine((v) => v.endTime > v.startTime, 'La fin doit être après le début');

/** Mise à jour partielle d'un créneau (mêmes règles de forme, sans exigence de présence). */
export const timetableEntryUpdateSchema = z.object({
  subject: z.string().trim().min(1).optional(),
  teacherId: z.string().nullish(),
  dayOfWeek: z.number().int().min(1).max(7).nullish(),
  date: dateSchema.nullish(),
  startTime: timeSchema.optional(),
  endTime: timeSchema.optional(),
  room: z.string().trim().nullish(),
  force: z.boolean().optional(),
});

/** Jour de la semaine d'une date ISO (1 = lundi … 7 = dimanche). */
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

type Slot = Pick<TimetableEntry, 'dayOfWeek' | 'date' | 'startTime' | 'endTime' | 'cancellations'>;

/** Deux créneaux tombent-ils au même moment ? Un cours hebdomadaire annulé à une date laisse la place ce jour-là. */
export function slotsCollide(a: Slot, b: Slot): boolean {
  if (a.startTime >= b.endTime || b.startTime >= a.endTime) return false;
  if (a.date && b.date) return a.date === b.date;
  if (!a.date && !b.date) return a.dayOfWeek === b.dayOfWeek;
  const [dated, weekly] = a.date ? [a, b] : [b, a];
  return weekdayOf(dated.date!) === weekly.dayOfWeek && !weekly.cancellations.includes(dated.date!);
}

/** Annulation d'une occurrence d'un créneau récurrent pour une date donnée. */
export const timetableCancelSchema = z.object({ date: dateSchema });

/** Créneau tel que renvoyé par l'API. */
export interface TimetableEntry {
  id: string;
  classId: string;
  className?: string;
  subject: string;
  teacherId: string | null;
  teacherName?: string | null;
  dayOfWeek: number | null;
  date: string | null;
  startTime: string;
  endTime: string;
  room: string | null;
  /** Dates (AAAA-MM-JJ) pour lesquelles ce créneau récurrent est annulé. */
  cancellations: string[];
}

export const timetableSort = (a: TimetableEntry, b: TimetableEntry) =>
  (a.dayOfWeek ?? 0) - (b.dayOfWeek ?? 0) ||
  a.startTime.localeCompare(b.startTime) ||
  a.endTime.localeCompare(b.endTime);

/** Minutes depuis minuit, pour positionner les créneaux dans une grille. */
export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** « 08:00 – 10:00 ». */
export const timeRangeLabel = (e: Pick<TimetableEntry, 'startTime' | 'endTime'>) =>
  `${e.startTime} – ${e.endTime}`;
