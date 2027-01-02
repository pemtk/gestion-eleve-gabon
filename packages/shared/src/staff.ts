import { z } from 'zod';
import { isPhoneValid } from './validation.js';

/** Ressources humaines : catégories, statuts, contrats et règles partagés par l'API et le web. */
export const STAFF_CATEGORIES = [
  'Enseignant',
  'Direction',
  'Administratif',
  'Responsable pédagogique',
  'Surveillant',
  'Agent technique',
] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];

/** « Parti » ne se choisit pas : il vient de l'archivage du dossier. */
export const STAFF_STATUSES = ['Actif', 'En congé', 'Suspendu'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number] | 'Parti';

export const CONTRACT_TYPES = [
  'CDI',
  'CDD',
  'Temporaire',
  'Vacataire',
  'Horaire',
  'Enseignant',
  'Prestation',
] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

export const PAY_MODES = ['Mensuel', 'Horaire', 'Mixte'] as const;
export type PayMode = (typeof PAY_MODES)[number];

export const STAFF_DOCUMENT_CATEGORIES = [
  'Contrat',
  'Pièce d’identité',
  'Diplôme',
  'Attestation ou certificat',
  'Décision administrative',
  'Lettre de mission',
  'Justificatif d’absence ou de congé',
  'Autre',
] as const;
/** Un contrat contient la rémunération : ce document demande le droit de voir les salaires. */
export const SALARY_DOCUMENT = 'Contrat';
export type StaffDocumentCategory = (typeof STAFF_DOCUMENT_CATEGORIES)[number];

/** Délai par défaut (en jours) avant la fin d'un contrat pour le signaler ; chaque école peut le changer. */
export const DEFAULT_CONTRACT_ALERT_DAYS = 30;
/** Personnes par page dans la liste du personnel. */
export const STAFF_PAGE_SIZE = 50;

const text = (max: number) => z.string().trim().max(max).default('');
const optionalId = z.string().trim().min(1).nullable().default(null);
const optionalDate = z.iso.date('Date invalide.').nullable().default(null);
/** Montant exact en texte (jamais de nombre flottant) : « 185000 » ou « 185000.50 ». */
const money = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Montant invalide.')
  .refine((amount) => /[1-9]/.test(amount), 'Le montant doit être supérieur à zéro.')
  .nullable()
  .default(null);
const optionalPhone = text(30).refine((phone) => !phone || isPhoneValid(phone), {
  message: 'Numéro de téléphone invalide',
});

export const staffInputSchema = z.object({
  /** Laissé vide, le matricule est attribué automatiquement. */
  number: text(30),
  firstName: z.string().trim().min(1, 'Le prénom est obligatoire.').max(100),
  lastName: z.string().trim().min(1, 'Le nom est obligatoire.').max(100),
  birthDate: optionalDate,
  nationality: text(60),
  phone: optionalPhone,
  email: z.email('Adresse e-mail invalide.').or(z.literal('')).default(''),
  address: text(300),
  emergencyName: text(120),
  emergencyPhone: optionalPhone,
  category: z.enum(STAFF_CATEGORIES),
  jobTitle: z.string().trim().min(1, 'La fonction est obligatoire.').max(120),
  status: z.enum(STAFF_STATUSES).default('Actif'),
  hiredOn: optionalDate,
  campusId: optionalId,
  departmentId: optionalId,
  managerId: optionalId,
  /** Compte enseignant de l'école auquel ce dossier correspond. */
  teacherId: optionalId,
});
export type StaffInput = z.infer<typeof staffInputSchema>;

/** Une modification peut porter un motif, conservé dans l'historique. */
export const staffUpdateSchema = staffInputSchema.extend({ reason: text(300) });

export const staffArchiveSchema = z.object({
  leftOn: z.iso.date('Date de départ invalide.'),
  reason: z.string().trim().min(1, 'Le motif du départ est obligatoire.').max(300),
});

export const contractInputSchema = z
  .object({
    reference: text(60),
    type: z.enum(CONTRACT_TYPES),
    signedOn: optionalDate,
    startDate: z.iso.date('Date de début invalide.'),
    endDate: optionalDate,
    payMode: z.enum(PAY_MODES),
    baseSalary: money,
    hourlyRate: money,
    conditions: text(2000),
  })
  .superRefine((contract, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (contract.endDate && contract.endDate < contract.startDate)
      issue('endDate', 'La fin du contrat précède son début.');
    if (contract.type === 'CDI' && contract.endDate)
      issue('endDate', 'Un CDI n’a pas de date de fin.');
    if (contract.type === 'CDD' && !contract.endDate)
      issue('endDate', 'Un CDD doit avoir une date de fin.');
    if (contract.payMode !== 'Horaire' && !contract.baseSalary)
      issue('baseSalary', 'Indiquez le salaire mensuel.');
    if (contract.payMode !== 'Mensuel' && !contract.hourlyRate)
      issue('hourlyRate', 'Indiquez le taux horaire.');
  });
export type ContractInput = z.infer<typeof contractInputSchema>;

export const contractSignSchema = z.object({ signedOn: z.iso.date('Date invalide.') });
export const contractEndSchema = z.object({
  terminatedOn: z.iso.date('Date invalide.'),
  reason: z.string().trim().min(1, 'Le motif est obligatoire.').max(300),
});

export const staffDocumentSchema = z.object({
  category: z.enum(STAFF_DOCUMENT_CATEGORIES),
  label: text(120),
  fileId: z.string().min(1),
  /** La personne concernée voit ce document dans « Mon dossier ». */
  visibleToStaff: z.boolean().default(false),
});
/** null retire la photo. */
export const staffPhotoSchema = z.object({ fileId: z.string().min(1).nullable() });
export const documentVisibilitySchema = z.object({ visibleToStaff: z.boolean() });

export const campusInputSchema = z.object({
  name: z.string().trim().min(1, 'Le nom du campus est obligatoire.').max(100),
  city: text(100),
  address: text(300),
  phone: optionalPhone,
  /** Responsable du campus : un membre du personnel en activité. */
  managerId: optionalId,
});
export const departmentInputSchema = z.object({
  name: z.string().trim().min(1, 'Le nom du département est obligatoire.').max(100),
});
export const staffSettingsSchema = z.object({
  contractAlertDays: z.number().int().min(1).max(365),
});

export type ContractState =
  'En attente de signature' | 'À venir' | 'En cours' | 'Expire bientôt' | 'Expiré' | 'Rompu';

export interface ContractDates {
  signedOn: string | null;
  startDate: string;
  endDate: string | null;
  terminatedOn: string | null;
}

/** Ajoute des jours à une date ISO (AAAA-MM-JJ), sans dépendre du fuseau de la machine. */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Date du jour des pays couverts (tous à UTC+1), au format ISO. */
export function todayIso(now = new Date()): string {
  return new Date(now.getTime() + 3_600_000).toISOString().slice(0, 10);
}

/** État d'un contrat à une date donnée : toujours calculé, jamais enregistré (il change avec le temps). */
export function contractState(
  contract: ContractDates,
  today: string,
  alertDays = DEFAULT_CONTRACT_ALERT_DAYS,
): ContractState {
  if (contract.terminatedOn && contract.terminatedOn <= today) return 'Rompu';
  if (contract.endDate && contract.endDate < today) return 'Expiré';
  if (!contract.signedOn) return 'En attente de signature';
  if (contract.startDate > today) return 'À venir';
  const end = [contract.endDate, contract.terminatedOn].filter((date) => date !== null).sort()[0];
  if (end && end <= addDays(today, alertDays)) return 'Expire bientôt';
  return 'En cours';
}

/** Un contrat demande une action s'il attend une signature, ou s'il se termine sans qu'un contrat plus récent prenne la suite. */
export function contractNeedsAction(state: ContractState, hasSuccessor: boolean): boolean {
  if (state === 'En attente de signature') return true;
  return (state === 'Expire bientôt' || state === 'Expiré') && !hasSuccessor;
}

/** « 185000.50 » → « 185 000,50 FCFA », sans passer par un nombre flottant. */
export function formatMoney(amount: string, currency = 'FCFA'): string {
  const [whole = '0', cents = ''] = amount.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${grouped}${/[1-9]/.test(cents) ? `,${cents.padEnd(2, '0')}` : ''}\u00a0${currency}`;
}

/* ---- Formes renvoyées par l'API ---- */
export interface StaffRow {
  id: string;
  number: string;
  firstName: string;
  lastName: string;
  category: StaffCategory;
  jobTitle: string;
  status: StaffStatus;
  phone: string;
  campus: string | null;
  department: string | null;
  photoFileId: string | null;
  archived: boolean;
}
export interface StaffListResult {
  rows: StaffRow[];
  total: number;
  page: number;
  pages: number;
}
export interface StaffSummary {
  active: number;
  teachers: number;
  unavailable: number;
  contractsToHandle: number;
  /** Enseignants de l'école qui n'ont pas encore de dossier du personnel. */
  teachersWithoutFile: number;
}
export interface StaffEvent {
  id: number;
  at: string;
  label: string;
  from: string | null;
  to: string | null;
  reason: string | null;
  author: string | null;
}
export interface StaffDocument {
  id: string;
  category: StaffDocumentCategory;
  label: string;
  fileId: string;
  fileName: string;
  size: number;
  createdAt: string;
  visibleToStaff: boolean;
}
/** Accès de la personne à « Mon dossier ». */
export type StaffPortalState = 'Fermé' | 'Invitation envoyée' | 'Ouvert';
export interface StaffMember extends StaffInput {
  id: string;
  photoFileId: string | null;
  campus: string | null;
  department: string | null;
  manager: string | null;
  archivedAt: string | null;
  leftOn: string | null;
  portal: StaffPortalState;
  events: StaffEvent[];
  documents: StaffDocument[];
}
export interface StaffContract extends ContractDates {
  id: string;
  staffId: string;
  reference: string;
  type: ContractType;
  payMode: PayMode;
  baseSalary: string | null;
  hourlyRate: string | null;
  conditions: string;
  endReason: string | null;
  state: ContractState;
}
/** Suivi des échéances : ne contient jamais de montant. */
export interface ContractAlert {
  id: string;
  staffId: string;
  staffName: string;
  reference: string;
  type: ContractType;
  startDate: string;
  endDate: string | null;
  state: ContractState;
}
export interface Campus {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  managerId: string | null;
  /** Nom du responsable ; null s'il n'y en a pas, ou pour un accès qui ne voit pas sa fiche. */
  managerName: string | null;
  staffCount: number;
}
export interface Department {
  id: string;
  name: string;
  staffCount: number;
}
export interface StaffStructure {
  campuses: Campus[];
  departments: Department[];
  contractAlertDays: number;
  /** Personnes pouvant être choisies comme responsable, hiérarchique ou de campus. */
  managers: { id: string; name: string }[];
  /** Comptes enseignants qui n'ont pas encore de dossier. */
  freeTeachers: { id: string; name: string }[];
}
