import { z } from 'zod';

/** Coordonnées de paiement d'une personne : un compte bancaire ou un numéro Mobile Money. */
export const BANK_KINDS = ['Compte bancaire', 'Mobile Money'] as const;
export type BankKind = (typeof BANK_KINDS)[number];

export const bankDetailsSchema = z.object({
  kind: z.enum(BANK_KINDS),
  /** Banque ou opérateur. */
  institution: z.string().trim().min(1, 'Indiquez la banque ou l’opérateur.').max(80),
  holder: z.string().trim().min(1, 'Indiquez le titulaire du compte.').max(120),
  /** Numéro de compte, RIB, IBAN ou numéro de téléphone, sans espaces : son format dépend du pays et de la banque. */
  number: z
    .string()
    .transform((value) => value.replace(/[\s.-]/g, '').toUpperCase())
    .pipe(z.string().regex(/^\+?[0-9A-Z]{6,34}$/, 'Numéro invalide : 6 à 34 chiffres ou lettres.')),
});
export type BankDetails = z.infer<typeof bankDetailsSchema>;

/** Coordonnées relues par l'école, avec la date de leur dernière modification. */
export interface StaffBankDetails extends BankDetails {
  updatedAt: string;
}

/** « CF4212345678 » → « •••• 5678 ». */
export const maskNumber = (number: string) => `•••• ${number.slice(-4)}`;
/** « CF4212345678 » → « CF42 1234 5678 » : plus facile à recopier sans erreur. */
export const groupNumber = (number: string) => number.replace(/(.{4})(?=.)/g, '$1 ');
