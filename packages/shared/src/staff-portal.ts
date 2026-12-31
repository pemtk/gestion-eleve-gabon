import type { BankDetails } from './staff-bank.js';
import { z } from 'zod';
import type { LeaveRules, MemberLeaves } from './leave.js';
import type { LoanDetail } from './loans.js';
import type { StaffAttendanceStatus } from './attendance.js';
import type { PayslipRow } from './payroll.js';
import { staffInputSchema, type StaffDocument, type StaffMember } from './staff.js';

/** « Mon dossier » : ce qu'un membre du personnel voit de lui-même, et ce qu'il peut demander. */

/** Coordonnées dont la personne peut demander la modification ; l'école valide avant tout changement. */
export const staffChangeSchema = staffInputSchema.pick({
  phone: true,
  email: true,
  address: true,
  emergencyName: true,
  emergencyPhone: true,
});
export type StaffChange = z.infer<typeof staffChangeSchema>;
export const STAFF_CHANGE_LABELS: Record<keyof StaffChange, string> = {
  phone: 'Téléphone',
  email: 'E-mail',
  address: 'Adresse',
  emergencyName: 'Personne à prévenir',
  emergencyPhone: 'Téléphone d’urgence',
};
export const STAFF_CHANGE_FIELDS = Object.keys(STAFF_CHANGE_LABELS) as (keyof StaffChange)[];

export const staffChangeDecisionSchema = z
  .object({ accepted: z.boolean(), note: z.string().trim().max(300).default('') })
  .refine((decision) => decision.accepted || decision.note, {
    path: ['note'],
    message: 'Le motif du refus est obligatoire.',
  });

export type StaffChangeStatus = 'Demandé' | 'Accepté' | 'Refusé';
export interface StaffChangeRequest {
  id: string;
  staffId: string;
  staffName: string;
  status: StaffChangeStatus;
  /** Champs modifiés seulement : valeur au moment de la demande, et valeur voulue. */
  changes: { field: keyof StaffChange; from: string; to: string }[];
  note: string;
  createdAt: string;
}

/** Dossier vu par son titulaire : ni historique interne, ni document non partagé. */
export interface MyStaffFile
  extends
    StaffChange,
    Pick<
      StaffMember,
      | 'id'
      | 'number'
      | 'firstName'
      | 'lastName'
      | 'photoFileId'
      | 'category'
      | 'jobTitle'
      | 'status'
      | 'hiredOn'
      | 'campus'
      | 'department'
      | 'manager'
    > {
  /** Rattaché à un compte enseignant : ses heures de cours s'affichent. */
  teaches: boolean;
  documents: StaffDocument[];
  /** Dernière demande de modification. */
  change: StaffChangeRequest | null;
}
export interface MyLeaves extends MemberLeaves {
  settings: LeaveRules;
}
export interface MyAttendanceDay {
  date: string;
  status: StaffAttendanceStatus;
  minutes: number | null;
  justified: boolean;
  note: string;
}
export interface MySession {
  date: string;
  startTime: string;
  endTime: string;
  minutes: number;
  className: string;
  subject: string;
  /** « Prévu » tant que le cours n'a pas été suivi. */
  status: string;
  validated: boolean;
}
export interface MyPresence {
  days: MyAttendanceDay[];
  sessions: MySession[];
}
export type MyPayslipRow = Pick<PayslipRow, 'id' | 'gross' | 'net' | 'paid'> & { month: string };
export interface MyPay {
  payslips: MyPayslipRow[];
  loans: LoanDetail[];
  /** Où l'école verse le salaire ; le numéro est masqué, sauf ses quatre derniers caractères. */
  bank: BankDetails | null;
}
