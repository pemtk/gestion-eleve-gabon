import { z } from 'zod';
import { COUNTRIES, countryByCode, DEFAULT_COUNTRY, type CountryCode } from './countries.js';
import { todayIso } from './format.js';
import { SCHOOL_LEVELS } from './types.js';

/** Seuil de confidentialité : une cellule de moins de 10 individus est masquée (§9.2). */
export const PRIVACY_THRESHOLD = 10;

export function maskSmallCell(count: number): number | null {
  return count < PRIVACY_THRESHOLD ? null : count;
}

export interface PasswordRule {
  key: 'length' | 'digit' | 'letter';
  label: string;
  ok: boolean;
}

/** Règles du mot de passe (§2.1) : 8 caractères minimum, dont un chiffre et une lettre. */
export function passwordRules(password: string): PasswordRule[] {
  return [
    { key: 'length', label: '8 caractères minimum', ok: password.length >= 8 },
    { key: 'digit', label: 'Au moins un chiffre', ok: /\d/.test(password) },
    { key: 'letter', label: 'Au moins une lettre', ok: /[a-zA-Z]/.test(password) },
  ];
}
export const isPasswordValid = (password: string) => passwordRules(password).every((r) => r.ok);

/** Numéro international E.164 (« +24107123456 ») ; une saisie nationale reçoit l'indicatif du pays. */
export function normalizePhone(input: string, country: CountryCode = DEFAULT_COUNTRY): string {
  const t = input.trim();
  const digits = t.replace(/\D/g, '');
  if (t.startsWith('+')) return `+${digits}`;
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  // Déjà international sans le « + » (« 24107123456 ») : indicatif connu + reliquat plausible.
  const dial = COUNTRIES.map((c) => c.dialCode).find((d) => {
    const rest = digits.length - d.length;
    return digits.startsWith(d) && rest >= 7 && rest <= 10;
  });
  if (dial) return `+${digits}`;
  return `+${countryByCode(country).dialCode}${digits}`;
}
export function formatPhone(input: string): string {
  const digits = normalizePhone(input).slice(1);
  const dial = COUNTRIES.map((c) => c.dialCode).find((d) => digits.startsWith(d));
  const local = dial ? digits.slice(dial.length) : digits;
  return `+${dial ?? ''} ${local.replace(/(\d{2})(?=\d)/g, '$1 ').trim()}`.replace(/^\+ /, '');
}

/** Vrai si la saisie devient un numéro international plausible une fois normalisée. */
export const isPhoneValid = (input: string) => /^\+[1-9]\d{6,14}$/.test(normalizePhone(input));

export const phoneSchema = z
  .string()
  .transform((s) => normalizePhone(s))
  .refine((d) => /^\+[1-9]\d{6,14}$/.test(d), 'Numéro de téléphone invalide');

/**
 * Saisie brute d'un formulaire de création (direction, élève, invitation) : on valide
 * la forme sans attribuer de pays — l'indicatif est choisi par le service selon
 * l'organisation de rattachement (un élève de Bangui tape « 70123456 » → +236).
 */
export const phoneInputSchema = z
  .string()
  .refine(
    (s) => /^\+?[\d\s().-]+$/.test(s.trim()) && s.replace(/\D/g, '').length >= 7,
    'Numéro de téléphone invalide',
  );

export const passwordSchema = z.string().refine(isPasswordValid, 'Mot de passe trop faible');

export const loginSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('password'), phone: phoneSchema, password: z.string().min(1) }),
  z.object({ mode: z.literal('otp'), phone: phoneSchema }),
]);

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  code: z.string().regex(/^\d{6}$/),
  /** Remis par `signup` à l'appareil qui s'inscrit : sans lui, le mot de passe saisi à l'inscription n'est pas repris. */
  signupToken: z.string().min(20).max(100).optional(),
});

export const signupSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  phone: phoneSchema,
  email: z.email().optional().or(z.literal('')),
  password: passwordSchema,
});

export const forgotSchema = z.object({
  phone: phoneSchema,
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  password: passwordSchema.optional(),
});

/** Définir un mot de passe quand le compte n'en a pas encore (compte créé par l'école, activé par SMS). */
export const passwordSetSchema = z
  .object({ next: passwordSchema, confirm: z.string() })
  .refine((v) => v.next === v.confirm, {
    path: ['confirm'],
    message: 'Les deux mots de passe ne sont pas identiques.',
  });

export const passwordChangeSchema = z
  .object({ current: z.string().min(1), next: passwordSchema, confirm: z.string() })
  .refine((v) => v.next === v.confirm, {
    path: ['confirm'],
    message: 'Les deux mots de passe ne sont pas identiques.',
  });

export const TASK_TYPES = ['Cours', 'Exercice', 'Devoir'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const taskInputSchema = z.object({
  classId: z.string(),
  subject: z.string().min(1),
  type: z.enum(TASK_TYPES),
  title: z.string().trim().min(1, 'Le titre est obligatoire.'),
  description: z.string().default(''),
  /** Jour d'échéance au format ISO (« 2025-11-14 »), calculé par le client au moment du clic. */
  due: z.iso.date(),
  estimateMinutes: z.number().int().positive().optional(),
  attachment: z.string().optional(),
  requirePhoto: z.boolean().default(false),
  graded: z.boolean().default(false),
  coefficient: z.number().positive().optional(),
});

export const selfEvaluationSchema = z.object({
  taskId: z.string(),
  evaluation: z.enum(['ok', 'doubt']),
  proof: z.boolean().default(false),
  seconds: z.number().int().nonnegative(),
});

export const gradeInputSchema = z.object({
  classId: z.string(),
  subject: z.string(),
  trimester: z.enum(['T1', 'T2', 'T3']),
  label: z.string().min(1),
  coefficient: z.number().positive(),
  /** Jour de l'évaluation ; celui de la saisie s'il manque. */
  heldOn: z.iso
    .date('Date invalide.')
    .refine((day) => day <= todayIso(), 'La date de l’évaluation ne peut pas être à venir.')
    .optional(),
  entries: z.array(
    z.object({
      studentId: z.string(),
      value: z.number().min(0).max(20),
      comment: z.string().default(''),
    }),
  ),
});

export const gradeCorrectionSchema = z.object({
  value: z.number().min(0).max(20),
  reason: z.string().trim().min(3, 'Le motif est obligatoire.'),
});

export const ATTENDANCE_STATUSES = ['P', 'A', 'R'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const JUSTIFICATIONS = ['Maladie', 'Raison familiale', 'Transport', 'Autre'] as const;
export const attendanceSchema = z.object({
  classId: z.string(),
  /** Jour de l'appel au format ISO (AAAA-MM-JJ). */
  date: z.iso.date('Date invalide (AAAA-MM-JJ).'),
  /** Cours de l'emploi du temps (« 08:00 – 10:00 ») ou matière sans emploi du temps ; vide = appel de la journée. */
  lesson: z.string().max(120).default(''),
  entries: z.array(
    z.object({
      studentId: z.string(),
      status: z.enum(ATTENDANCE_STATUSES),
      justification: z.enum(JUSTIFICATIONS).optional(),
    }),
  ),
});

export const announcementSchema = z.object({
  title: z.string().trim().optional(),
  message: z.string().trim().min(1),
  audience: z.enum(['school', 'level', 'class', 'teachers', 'parents']),
  target: z.string().optional(),
  /** Fichier téléversé au préalable (`POST /files`, usage « attachment »). */
  attachmentFileId: z.string().optional(),
});

export const REPORT_KINDS = ['conduite', 'confidentiel'] as const;
export const reportInputSchema = z.object({
  studentId: z.string(),
  kind: z.enum(REPORT_KINDS),
  description: z.string().trim().min(1),
});

export const inviteSchema = z.object({
  name: z.string().trim().min(1),
  phone: phoneInputSchema,
  role: z.enum(['enseignant', 'agent', 'partenaire']).default('enseignant'),
  scopes: z.array(z.string()).default([]),
});

/** Longueur du code d'invitation parent : assez long pour ne pas pouvoir être deviné. */
export const PARENT_CODE_LENGTH = 8;
export const isParentCode = (code: string) =>
  code.length === PARENT_CODE_LENGTH && /^\d+$/.test(code);

export const linkChildSchema = z.object({
  mode: z.enum(['code', 'qr']),
  code: z
    .string()
    .refine(isParentCode, `Le code comporte ${PARENT_CODE_LENGTH} chiffres.`)
    .optional(),
  relation: z.enum(['père', 'mère', 'tuteur', 'tutrice', 'autre']),
});

/** Responsable d'un établissement (compte de direction créé avec l'école, invité par SMS). */
export const directorSchema = z.object({
  name: z.string().trim().min(1, 'Le nom de la direction est obligatoire.'),
  phone: phoneInputSchema,
});

/** Région cohérente avec le pays choisi (province gabonaise, préfecture centrafricaine…). */
const regionCheck = (o: { country: CountryCode; province?: string }, ctx: z.RefinementCtx) => {
  if (!o.province) return;
  if (!(countryByCode(o.country).regions as readonly string[]).includes(o.province))
    ctx.addIssue({ code: 'custom', path: ['province'], message: 'Région inconnue pour ce pays.' });
};

const organizationBase = z.object({
  type: z.enum(['École', 'Diocèse', 'Réseau']),
  name: z.string().trim().min(1),
  address: z.string().default(''),
  phone: z.string().default(''),
  email: z.string().default(''),
  parentId: z.string().optional(),
  /** Pays de l'organisation : détermine l'indicatif téléphonique et la liste des régions. */
  country: z.enum(COUNTRIES.map((c) => c.code) as [CountryCode, ...CountryCode[]]).default('GA'),
  /** Région de l'école (province ou préfecture selon le pays) : indicateurs par région du partenaire. */
  province: z.string().optional(),
  level: z.enum(SCHOOL_LEVELS).optional(),
  /** Direction de l'école : son compte est créé et invité par SMS. Sans objet pour un diocèse ou un réseau. */
  director: directorSchema.optional(),
});

export const organizationSchema = organizationBase.superRefine(regionCheck);
/** Fiche d'une organisation existante (PATCH admin) : nom, pays, région, niveau et rattachement. */
export const organizationUpdateSchema = organizationBase
  .pick({ country: true, province: true, level: true })
  .extend({ name: z.string().trim().min(1).optional(), parentId: z.string().nullable().optional() })
  .superRefine(regionCheck);

/** Premier administrateur de la plateforme (commande `admin:create`). */
export const platformAdminSchema = z.object({
  name: z.string().trim().min(1),
  phone: phoneSchema,
  password: passwordSchema,
});

export const PLANS = ['Essentiel', 'Standard', 'Réseau', 'Diocésain'] as const;
export type Plan = (typeof PLANS)[number];
export const subscriptionSchema = z.object({
  plan: z.enum(PLANS),
  period: z.enum(['mensuelle', 'annuelle']),
  active: z.boolean(),
  /** Nouvelle échéance (prolongation d'un essai) ; absente = inchangée. */
  endsOn: z.iso.date().optional(),
});

export const visitReportSchema = z.object({
  schoolId: z.string(),
  date: z.string(),
  observations: z.string().trim().min(1),
  /** Fichier téléversé au préalable (`POST /files`, usage « report »). */
  attachmentFileId: z.string().optional(),
  visibleToSchool: z.boolean().default(false),
});

export const rewardSchema = z.object({
  label: z.string().trim().min(1),
  threshold: z.number().int().positive(),
});

const yearPeriod = z.object({
  start: z.iso.date('Date de début invalide.'),
  end: z.iso.date('Date de fin invalide.'),
});
/** Année scolaire : des trimestres qui se suivent, à l'intérieur de l'année. */
export const schoolYearSchema = yearPeriod
  .extend({
    /** Année à modifier ; absent = nouvelle année. */
    id: z.string().optional(),
    label: z.string().trim().min(1),
    terms: z
      .array(
        yearPeriod.extend({ name: z.string().trim().min(1), coefficient: z.number().positive() }),
      )
      .min(1)
      .max(3),
  })
  .superRefine((year, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', path: ['terms'], message });
    if (year.end <= year.start) issue('L’année doit se terminer après son début.');
    year.terms.forEach((term, index) => {
      if (term.end <= term.start) issue(`${term.name} : la fin doit être après le début.`);
      if (term.start < year.start || term.end > year.end)
        issue(`${term.name} : les dates sortent de l’année scolaire.`);
      if (index && term.start <= year.terms[index - 1]!.end)
        issue(`${term.name} commence avant la fin du trimestre précédent.`);
    });
  });

export const classInputSchema = z.object({
  level: z.enum(['Primaire', 'Collège', 'Lycée']),
  name: z.string().trim().min(1),
  capacity: z.number().int().positive(),
});

/** Prochain état d'un signalement confidentiel (§11.2) : accusé → évaluation → plan d'action → clôture. */
export const CASE_STEPS = [
  'Accusé de réception',
  'Première évaluation',
  'Plan d’action',
  'Clôture',
] as const;
export const caseEvaluationSchema = z.object({
  gravity: z.enum(['Faible', 'Modérée', 'Élevée']),
  measures: z.string().default(''),
  informDirector: z.boolean().default(false),
  informFamily: z.boolean().default(false),
});
export const caseCloseSchema = z.object({
  summary: z.string().trim().min(1),
  directorAgreement: z.literal(true),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type TaskInput = z.infer<typeof taskInputSchema>;
export type GradeInput = z.infer<typeof gradeInputSchema>;
export type AttendanceInput = z.infer<typeof attendanceSchema>;
