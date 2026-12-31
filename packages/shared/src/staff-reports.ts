import { z } from 'zod';
import { monthSchema } from './attendance.js';
import type { SchoolPermission } from './school-access.js';
import { STAFF_CATEGORIES } from './staff.js';

/** Rapports du personnel : leur nom, ce qu'ils contiennent et le droit qu'ils demandent. */
export const STAFF_REPORTS = {
  effectifs: {
    label: 'Effectifs',
    about: 'Personnes en poste par campus, département et catégorie, à ce jour.',
    permission: 'staff.read',
    dated: false,
  },
  contrats: {
    label: 'Contrats',
    about: 'Dernier contrat de chaque personne en poste, sans montant, à ce jour.',
    permission: 'staff.read',
    dated: false,
  },
  presences: {
    label: 'Présences',
    about: 'Jours pointés par personne sur la période.',
    permission: 'attendance.write',
    dated: true,
  },
  conges: {
    label: 'Congés',
    about: 'Congés approuvés qui touchent la période.',
    permission: 'leave.request',
    dated: true,
  },
  heures: {
    label: 'Heures de cours',
    about: 'Heures prévues, réalisées et validées par enseignant.',
    permission: 'hours.validate',
    dated: true,
  },
  'masse-salariale': {
    label: 'Masse salariale',
    about: 'Total de chaque paie validée ou clôturée. Les brouillons ne comptent pas.',
    permission: 'payroll.prepare',
    dated: true,
  },
  remunerations: {
    label: 'Rémunérations',
    about: 'Bulletins des paies validées ou clôturées, mois par mois.',
    permission: 'payroll.prepare',
    dated: true,
  },
  paiements: {
    label: 'Paiements',
    about: 'Versements enregistrés sur la période, hors annulations.',
    permission: 'payroll.prepare',
    dated: true,
  },
  avances: {
    label: 'Avances et prêts',
    about: 'Avances et prêts versés, avec ce qui reste à rembourser à ce jour.',
    permission: 'loans.manage',
    dated: false,
  },
} as const satisfies Record<
  string,
  { label: string; about: string; permission: SchoolPermission; dated: boolean }
>;
export type StaffReportKind = keyof typeof STAFF_REPORTS;
export const STAFF_REPORT_KINDS = Object.keys(STAFF_REPORTS) as [
  StaffReportKind,
  ...StaffReportKind[],
];
export const REPORT_FORMATS = ['pdf', 'xlsx', 'csv'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

const MAX_MONTHS = 24;
const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
/** Période (mois de début et de fin inclus) et filtres d'un rapport. */
export const reportFilterSchema = z
  .object({
    from: monthSchema,
    to: monthSchema,
    campusId: z.string().optional(),
    departmentId: z.string().optional(),
    category: z.enum(STAFF_CATEGORIES).optional(),
  })
  .refine((filter) => filter.to >= filter.from, {
    path: ['to'],
    message: 'La fin de la période précède son début.',
  })
  .refine((filter) => monthIndex(filter.to) - monthIndex(filter.from) < MAX_MONTHS, {
    path: ['to'],
    message: `Un rapport couvre ${MAX_MONTHS} mois au plus.`,
  });
export type ReportFilter = z.infer<typeof reportFilterSchema>;

/** Mois d'une période, bornes comprises. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  for (let index = monthIndex(from) - 1; index < monthIndex(to); index += 1)
    months.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`);
  return months;
}

export type ReportColumnType = 'text' | 'number' | 'money' | 'date';
export interface ReportColumn {
  label: string;
  type: ReportColumnType;
}
/** Montant : décimal exact en texte. Date : AAAA-MM-JJ. */
export type ReportValue = string | number | null;
export interface StaffReport {
  kind: StaffReportKind;
  title: string;
  school: string;
  /** Période et filtres appliqués, en clair. */
  scope: string;
  columns: ReportColumn[];
  rows: ReportValue[][];
  /** Ligne de total, alignée sur les colonnes ; null si une somme n'a pas de sens. */
  totals: ReportValue[] | null;
}
export interface StaffReportOptions {
  campuses: { id: string; name: string }[];
  departments: { id: string; name: string }[];
}
