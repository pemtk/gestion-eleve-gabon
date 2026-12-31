import { z } from 'zod';
import { isPhoneValid } from './validation.js';
import { STAFF_CATEGORIES, STAFF_DOCUMENT_CATEGORIES, type StaffCategory } from './staff.js';

/** Recrutement : postes ouverts, candidatures, entretiens et embauche. */

/** Étapes d'une candidature en cours, dans l'ordre. */
export const APPLICATION_STEPS = ['Reçue', 'Présélectionnée', 'Entretien', 'Retenue'] as const;
/** Fins possibles sans embauche : la candidature peut être rouverte. */
export const APPLICATION_ENDS = ['Refusée', 'Désistement'] as const;
export const HIRED = 'Embauchée';
export const APPLICATION_STATUSES = [...APPLICATION_STEPS, ...APPLICATION_ENDS, HIRED] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const isOpenApplication = (status: ApplicationStatus): boolean =>
  (APPLICATION_STEPS as readonly string[]).includes(status);

const text = (max: number) => z.string().trim().max(max).default('');
const required = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const optionalId = z.string().trim().min(1).nullable().default(null);

export const openingInputSchema = z.object({
  title: required(120, 'L’intitulé du poste est obligatoire.'),
  category: z.enum(STAFF_CATEGORIES),
  campusId: optionalId,
  departmentId: optionalId,
  /** Nombre de personnes à recruter. */
  positions: z.number().int().min(1, 'Indiquez au moins une place.').max(200).default(1),
  /** Date limite de candidature. */
  closesOn: z.iso.date('Date invalide.').nullable().default(null),
  description: text(4000),
});
export type OpeningInput = z.infer<typeof openingInputSchema>;
export const openingStateSchema = z.object({ closed: z.boolean() });

export const applicationInputSchema = z
  .object({
    /** Poste visé ; vide pour une candidature spontanée. */
    openingId: optionalId,
    firstName: required(100, 'Le prénom est obligatoire.'),
    lastName: required(100, 'Le nom est obligatoire.'),
    phone: text(30).refine((phone) => !phone || isPhoneValid(phone), {
      message: 'Numéro de téléphone invalide',
    }),
    email: z.email('Adresse e-mail invalide.').or(z.literal('')).default(''),
    /** Comment la candidature est arrivée (annonce, recommandation…). */
    source: text(120),
    note: text(2000),
    receivedOn: z.iso.date('Date invalide.'),
  })
  .refine((application) => application.phone || application.email, {
    path: ['phone'],
    message: 'Indiquez un téléphone ou une adresse e-mail.',
  });
export type ApplicationInput = z.infer<typeof applicationInputSchema>;

export const applicationDecisionSchema = z
  .object({
    status: z.enum([...APPLICATION_STEPS, ...APPLICATION_ENDS]),
    note: text(1000),
  })
  .refine((decision) => decision.status !== 'Refusée' || decision.note, {
    path: ['note'],
    message: 'Indiquez le motif du refus.',
  });
export type ApplicationDecision = z.infer<typeof applicationDecisionSchema>;

export const interviewInputSchema = z.object({
  date: z.iso.date('Date invalide.'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure invalide.'),
  place: text(120),
  /** Personnes qui mènent l'entretien. */
  interviewers: text(200),
});
export const interviewResultSchema = z.object({
  rating: z.number().int().min(1, 'Choisissez une note de 1 à 5.').max(5),
  summary: required(2000, 'Résumez l’entretien.'),
});

export const applicationDocumentSchema = z.object({
  category: z.enum(STAFF_DOCUMENT_CATEGORIES),
  label: text(120),
  fileId: z.string().min(1),
});

export const hireSchema = z.object({
  jobTitle: required(120, 'La fonction est obligatoire.'),
  category: z.enum(STAFF_CATEGORIES),
  hiredOn: z.iso.date('Date de recrutement invalide.'),
  campusId: optionalId,
  departmentId: optionalId,
});
export type HireInput = z.infer<typeof hireSchema>;

/* ---- Formes renvoyées par l'API ---- */
export interface JobOpening extends OpeningInput {
  id: string;
  campus: string | null;
  department: string | null;
  closedAt: string | null;
  /** Candidatures encore en cours, et personnes déjà embauchées sur ce poste. */
  open: number;
  hired: number;
}
export interface ApplicationRow {
  id: string;
  openingId: string | null;
  opening: string | null;
  firstName: string;
  lastName: string;
  status: ApplicationStatus;
  receivedOn: string;
  /** Moyenne des notes d'entretien, sur 5 ; null sans entretien évalué. */
  rating: number | null;
  /** Prochain entretien prévu. */
  nextInterview: { date: string; time: string } | null;
}
export interface Interview extends z.infer<typeof interviewInputSchema> {
  id: string;
  rating: number | null;
  summary: string;
}
export interface ApplicationDocument {
  id: string;
  category: string;
  label: string;
  fileId: string;
  size: number;
}
export interface ApplicationDetail extends Omit<ApplicationRow, 'nextInterview'> {
  phone: string;
  email: string;
  source: string;
  note: string;
  /** Catégorie, campus et département du poste, repris à l'embauche. */
  category: StaffCategory | null;
  campusId: string | null;
  departmentId: string | null;
  decisionNote: string;
  decidedBy: string | null;
  decidedAt: string | null;
  staffId: string | null;
  interviews: Interview[];
  documents: ApplicationDocument[];
}
export interface RecruitmentBoard {
  openings: JobOpening[];
  applications: ApplicationRow[];
}
