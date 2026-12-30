import { z } from 'zod';

/** Présences du personnel : pointage par jour et bilan du mois. */
export const STAFF_ATTENDANCE_STATUSES = [
  'Présent',
  'Absent',
  'Retard',
  'Départ anticipé',
  'Permission',
] as const;
export type StaffAttendanceStatus = (typeof STAFF_ATTENDANCE_STATUSES)[number];

/** Un retard ou un départ anticipé se mesure en minutes. */
export const isTimed = (status: string) => status === 'Retard' || status === 'Départ anticipé';
/** Une absence, un retard ou un départ anticipé peut être justifié. */
export const canBeJustified = (status: string) => status === 'Absent' || isTimed(status);

export const monthSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Mois attendu (AAAA-MM).');

const markSchema = z
  .object({
    staffId: z.string().min(1),
    /** null efface le pointage de ce jour. */
    status: z.enum(STAFF_ATTENDANCE_STATUSES).nullable(),
    minutes: z.number().int().min(1).max(1440).nullable().default(null),
    justified: z.boolean().default(false),
    note: z.string().trim().max(300).default(''),
  })
  .refine((mark) => !mark.status || !isTimed(mark.status) || mark.minutes, {
    path: ['minutes'],
    message: 'Indiquez le nombre de minutes de chaque retard ou départ anticipé.',
  })
  .transform((mark) => ({
    ...mark,
    minutes: mark.status && isTimed(mark.status) ? mark.minutes : null,
    justified: !!mark.status && canBeJustified(mark.status) && mark.justified,
  }));
export type StaffAttendanceMark = z.infer<typeof markSchema>;

export const staffAttendanceSchema = z.object({
  date: z.iso.date('Date invalide.'),
  marks: z.array(markSchema).min(1).max(2000),
});

/** Ligne de la feuille d'un jour. */
export interface StaffAttendanceRow {
  staffId: string;
  number: string;
  name: string;
  jobTitle: string;
  /** Un congé approuvé couvre ce jour (son type reste réservé à la page des congés). */
  onLeave: boolean;
  status: StaffAttendanceStatus | null;
  minutes: number | null;
  justified: boolean;
  note: string;
}
/** Bilan d'une personne sur un mois. */
export interface StaffAttendanceSummary {
  staffId: string;
  number: string;
  name: string;
  present: number;
  absent: number;
  unjustified: number;
  late: number;
  leftEarly: number;
  permission: number;
  /** Minutes de retard et de départ anticipé non justifiées. */
  lostMinutes: number;
}

/** 95 → « 1 h 35 » ; 120 → « 2 h ». */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}

/** Premier et dernier jour d'un mois « AAAA-MM ». */
export function monthBounds(month: string): { from: string; to: string } {
  const [year = 0, number = 1] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${last}` };
}
