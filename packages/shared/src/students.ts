import { z } from 'zod';
import { todayIso } from './format.js';
import { phoneInputSchema } from './validation.js';

/* Fiche d'un élève : identité, contacts de la famille et téléphone propre (facultatif). */

export const SEXES = { F: 'Féminin', M: 'Masculin' } as const;
export type Sex = keyof typeof SEXES;

export const CONTACT_RELATIONS = ['Père', 'Mère', 'Tuteur', 'Tutrice', 'Autre'] as const;
export type ContactRelation = (typeof CONTACT_RELATIONS)[number];
export const MAX_CONTACTS = 3;

/** Matricule automatique : « E-0001 ». */
export const studentNumber = (rank: number) => `E-${String(rank).padStart(4, '0')}`;

const optionalPhone = z.literal('').or(phoneInputSchema);
const text = (max: number) => z.string().trim().max(max);

/** Personne à joindre pour un élève. Le même numéro peut servir pour plusieurs enfants : ce n'est pas un compte. */
export const studentContactSchema = z.object({
  name: z.string().trim().min(1, 'Le nom du contact est obligatoire.').max(120),
  relation: z.enum(CONTACT_RELATIONS),
  phone: phoneInputSchema,
});
export type StudentContact = z.infer<typeof studentContactSchema>;

/** Renseignements facultatifs ; un champ absent laisse la fiche inchangée, un champ vide l'efface. */
const details = {
  /** Téléphone de l'élève lui-même : il lui ouvre un compte. Sans téléphone, l'élève est inscrit sans compte. */
  phone: optionalPhone.optional(),
  /** Laissé vide à l'inscription, le matricule est attribué automatiquement. */
  number: text(30).optional(),
  sex: z
    .literal('')
    .or(z.enum(['F', 'M']))
    .optional(),
  birthDate: z
    .literal('')
    .or(
      z.iso
        .date('Date de naissance invalide.')
        .refine((day) => day < todayIso(), 'La date de naissance ne peut pas être à venir.'),
    )
    .optional(),
  birthPlace: text(120).optional(),
  address: text(300).optional(),
  contacts: z
    .array(studentContactSchema)
    .max(MAX_CONTACTS, `${MAX_CONTACTS} contacts au maximum.`)
    .optional(),
};

export const newStudentSchema = z.object({
  lastName: z.string().trim().min(1, 'Le nom est obligatoire.').max(100),
  firstName: z.string().trim().min(1, 'Le prénom est obligatoire.').max(100),
  classId: z.string().min(1, 'Choisissez la classe.'),
  ...details,
});
export type NewStudent = z.infer<typeof newStudentSchema>;

/** Modification de la fiche d'un élève ; un changement de classe est un transfert. */
export const studentUpdateSchema = newStudentSchema;
export type StudentUpdate = z.infer<typeof studentUpdateSchema>;
