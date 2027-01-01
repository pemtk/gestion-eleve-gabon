import { z } from 'zod';
import { monthSchema } from './attendance.js';
import { addDays } from './staff.js';
import { minutesOf } from './timetable.js';

/** Heures de cours : suivi de chaque cours prévu, puis validation avant la paie. */
export const SESSION_STATUSES = ['Dispensé', 'Annulé', 'Reporté', 'Remplacé'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const teachingSessionSchema = z
  .object({
    entryId: z.string().min(1),
    /** Jour où le cours était prévu. */
    date: z.iso.date('Date invalide.'),
    /** null remet le cours à « prévu ». */
    status: z.enum(SESSION_STATUSES).nullable(),
    substituteId: z.string().min(1).nullable().default(null),
    heldOn: z.iso.date('Date de report invalide.').nullable().default(null),
  })
  .superRefine((session, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (session.status === 'Remplacé' && !session.substituteId)
      issue('substituteId', 'Choisissez l’enseignant remplaçant.');
    if (session.status === 'Reporté' && !session.heldOn)
      issue('heldOn', 'Indiquez la date du cours reporté.');
  })
  .transform((session) => ({
    ...session,
    substituteId: session.status === 'Remplacé' ? session.substituteId : null,
    heldOn: session.status === 'Reporté' ? session.heldOn : null,
  }));
export type TeachingSessionInput = z.infer<typeof teachingSessionSchema>;

export const teacherMonthSchema = z.object({ teacherId: z.string().min(1), month: monthSchema });
export const reopenHoursSchema = teacherMonthSchema.extend({
  reason: z.string().trim().min(1, 'Le motif est obligatoire.').max(300),
});

/** Un cours prévu à l'emploi du temps, avec ce qui s'est réellement passé. */
export interface TeachingSession {
  entryId: string;
  date: string;
  startTime: string;
  endTime: string;
  minutes: number;
  className: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  status: SessionStatus | null;
  substituteId: string | null;
  substituteName: string | null;
  heldOn: string | null;
  validated: boolean;
}
/** Heures d'un enseignant sur un mois (en minutes). */
export interface TeachingHoursRow {
  teacherId: string;
  name: string;
  planned: number;
  done: number;
  validated: number;
  /** Cours passés dont on ne sait pas encore s'ils ont eu lieu. */
  toRecord: number;
}
export interface TeachingHours {
  rows: TeachingHoursRow[];
  sessions: TeachingSession[];
  teachers: { id: string; name: string }[];
}

export const sessionMinutes = (session: { startTime: string; endTime: string }) =>
  minutesOf(session.endTime) - minutesOf(session.startTime);

type Outcome = Pick<TeachingSession, 'teacherId' | 'status' | 'substituteId' | 'heldOn' | 'date'>;

/** Enseignant à qui le cours est dû : le remplaçant s'il y en a un, personne si le cours est annulé ou n'a pas encore eu lieu. */
export function payableTeacher(session: Outcome, today: string): string | null {
  if (!session.status || session.status === 'Annulé') return null;
  if ((session.heldOn ?? session.date) > today) return null;
  return session.status === 'Remplacé' ? session.substituteId : session.teacherId;
}

/** Jours d'un intervalle où un créneau a lieu : chaque semaine, ou une seule fois s'il est daté. */
export function occurrencesOf(
  entry: { dayOfWeek: number | null; date: string | null },
  from: string,
  to: string,
): string[] {
  if (entry.date) return entry.date >= from && entry.date <= to ? [entry.date] : [];
  if (!entry.dayOfWeek) return [];
  const firstDay = new Date(`${from}T00:00:00Z`).getUTCDay() || 7;
  const days: string[] = [];
  for (
    let day = addDays(from, (entry.dayOfWeek - firstDay + 7) % 7);
    day <= to;
    day = addDays(day, 7)
  )
    days.push(day);
  return days;
}

/** Totaux par enseignant : les heures remplacées comptent pour le remplaçant. */
export function teachingTotals(sessions: TeachingSession[], today: string): TeachingHoursRow[] {
  const rows = new Map<string, TeachingHoursRow>();
  const rowOf = (teacherId: string, name: string) => {
    const row = rows.get(teacherId) ?? {
      teacherId,
      name,
      planned: 0,
      done: 0,
      validated: 0,
      toRecord: 0,
    };
    rows.set(teacherId, row);
    return row;
  };
  for (const session of sessions) {
    const planned = rowOf(session.teacherId, session.teacherName);
    planned.planned += session.minutes;
    if (!session.status && session.date <= today) planned.toRecord += 1;
    const payee = payableTeacher(session, today);
    if (!payee) continue;
    const row =
      payee === session.teacherId ? planned : rowOf(payee, session.substituteName ?? 'Remplaçant');
    row.done += session.minutes;
    if (session.validated) row.validated += session.minutes;
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
