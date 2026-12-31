import { z } from 'zod';
import { holidayOn, type Holiday } from './holidays.js';
import { addDays } from './staff.js';

/** Congés et permissions du personnel. Aucune durée légale n'est supposée : chaque école saisit ses propres droits. */
export const LEAVE_STATUSES = ['Demandé', 'Vérifié', 'Approuvé', 'Refusé', 'Annulé'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];
/** Une demande encore en cours de traitement. */
export const PENDING_LEAVE: LeaveStatus[] = ['Demandé', 'Vérifié'];

export const LEAVE_CREDIT_KINDS = ['Solde initial', 'Droits acquis', 'Régularisation'] as const;
export type LeaveCreditKind = (typeof LEAVE_CREDIT_KINDS)[number];

const leaveTypeSchema = z.object({
  name: z.string().trim().min(1, 'Nommez chaque type de congé.').max(60),
  /** Les jours pris se retirent du solde. */
  deducts: z.boolean(),
  /** Les jours pris ne sont pas payés (retenue calculée dans la paie). */
  unpaid: z.boolean().default(false),
});
export const leaveSettingsSchema = z.object({
  types: z
    .array(leaveTypeSchema)
    .min(1, 'Gardez au moins un type de congé.')
    .max(30)
    .refine(
      (types) => new Set(types.map((type) => type.name.toLowerCase())).size === types.length,
      'Deux types de congé portent le même nom.',
    ),
  /** Jours décomptés (1 = lundi … 7 = dimanche). */
  workingDays: z
    .array(z.number().int().min(1).max(7))
    .min(1, 'Choisissez au moins un jour travaillé.')
    .transform((days) => [...new Set(days)].sort()),
  /** Une demande doit être vérifiée par un responsable avant d'être approuvée. */
  reviewRequired: z.boolean(),
});
export type LeaveSettings = z.infer<typeof leaveSettingsSchema>;
/** Règles utiles pour décompter un congé : réglages de l'école et ses jours fériés. */
export interface LeaveRules extends LeaveSettings {
  holidays: Holiday[];
}

export const DEFAULT_LEAVE_SETTINGS: LeaveSettings = {
  types: [
    { name: 'Congé annuel', deducts: true, unpaid: false },
    { name: 'Maladie', deducts: false, unpaid: false },
    { name: 'Événement familial', deducts: false, unpaid: false },
    { name: 'Permission exceptionnelle', deducts: false, unpaid: false },
    { name: 'Maternité ou paternité', deducts: false, unpaid: false },
    { name: 'Sans solde', deducts: false, unpaid: true },
  ],
  workingDays: [1, 2, 3, 4, 5, 6],
  reviewRequired: false,
};

/** Durée la plus longue d'une demande : au-delà, il s'agit d'une erreur de saisie. */
const MAX_DAYS = 366;
export const leaveInputSchema = z
  .object({
    type: z.string().trim().min(1, 'Choisissez le type de congé.'),
    startDate: z.iso.date('Date de début invalide.'),
    endDate: z.iso.date('Date de fin invalide.'),
    reason: z.string().trim().max(500).default(''),
  })
  .refine((leave) => leave.endDate >= leave.startDate, {
    path: ['endDate'],
    message: 'La fin du congé précède son début.',
  })
  .refine((leave) => leave.endDate <= addDays(leave.startDate, MAX_DAYS), {
    path: ['endDate'],
    message: 'Un congé ne peut pas dépasser un an.',
  });
export type LeaveInput = z.infer<typeof leaveInputSchema>;

export const leaveDecisionSchema = z.object({ note: z.string().trim().max(300).default('') });
export const leaveRefusalSchema = z.object({
  note: z.string().trim().min(1, 'Le motif est obligatoire.').max(300),
});
export const leaveCreditSchema = z.object({
  /** null = tout le personnel en poste. */
  staffId: z.string().min(1).nullable().default(null),
  kind: z.enum(LEAVE_CREDIT_KINDS),
  /** Nombre de jours exact en texte : « 2.5 », « -1 ». */
  days: z
    .string()
    .trim()
    .regex(/^-?\d{1,3}(\.\d{1,2})?$/, 'Nombre de jours invalide.')
    .refine((days) => Number(days) !== 0, 'Le nombre de jours ne peut pas être zéro.'),
  note: z.string().trim().max(300).default(''),
});
export type LeaveCreditInput = z.infer<typeof leaveCreditSchema>;

/** Jours décomptés entre deux dates incluses, selon les jours travaillés de l'école et ses jours fériés. */
export function leaveDays(
  startDate: string,
  endDate: string,
  workingDays: number[],
  holidays: Holiday[] = [],
): number {
  let days = 0;
  for (let day = startDate; day <= endDate; day = addDays(day, 1))
    if (
      workingDays.includes(new Date(`${day}T00:00:00Z`).getUTCDay() || 7) &&
      !holidayOn(day, holidays)
    )
      days += 1;
  return days;
}

/** « 2.50 » → « 2,5 jours ». */
export const daysLabel = (days: number) =>
  `${String(Math.round(days * 100) / 100).replace('.', ',')} jour${Math.abs(days) >= 2 ? 's' : ''}`;

export interface StaffLeave {
  id: string;
  staffId: string;
  staffName: string;
  type: string;
  deducts: boolean;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  createdBy: string | null;
  reviewedBy: string | null;
  decidedBy: string | null;
  decisionNote: string;
  /** Solde actuel de la personne, avant ce congé s'il n'est pas encore approuvé. */
  remaining: number;
}
export interface LeaveCredit {
  id: number;
  at: string;
  kind: LeaveCreditKind;
  days: number;
  note: string;
  author: string | null;
}
export interface LeaveBalance {
  initial: number;
  acquired: number;
  adjusted: number;
  taken: number;
  remaining: number;
}
/** Congés d'une personne : solde, mouvements et demandes. */
export interface MemberLeaves {
  balance: LeaveBalance;
  credits: LeaveCredit[];
  leaves: StaffLeave[];
}
