import { z } from 'zod';

/** Nombre de codes de secours remis à l'activation ; chacun sert une seule fois. */
export const RECOVERY_CODE_COUNT = 10;
/** Alphabet des codes de secours : sans 0, O, 1, I, L, U, faciles à confondre à la lecture. */
export const RECOVERY_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const RECOVERY_CODE_LENGTH = 10;

/** Code tel qu'il est comparé : sans espace ni tiret, en majuscules. */
export const normalizeTwoStepCode = (code: string) =>
  code.replace(/[^0-9a-zA-Z]/g, '').toUpperCase();

/** Code de l'application d'authentification (6 chiffres), par opposition à un code de secours. */
export const isAppCode = (code: string) => /^\d{6}$/.test(normalizeTwoStepCode(code));

/** Code de secours affiché en deux groupes (« ABCDE-FGH23 »). */
export const formatRecoveryCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

/** Code de l'application ou code de secours. */
const twoStepCodeSchema = z
  .string()
  .max(40)
  .transform(normalizeTwoStepCode)
  .refine((code) => isAppCode(code) || code.length === RECOVERY_CODE_LENGTH, {
    message: 'Saisissez les 6 chiffres de votre application, ou un code de secours.',
  });

export const twoStepCodeBodySchema = z.object({ code: twoStepCodeSchema });
export const twoStepLoginSchema = z.object({
  challenge: z.string().min(20).max(2000),
  code: twoStepCodeSchema,
});
export const twoStepSetupSchema = z.object({ password: z.string().max(200).optional() });

/** Réponse de la connexion quand le compte demande un second code : aucun jeton n'est encore remis. */
export interface TwoStepChallenge {
  twoStepRequired: true;
  challenge: string;
}

/** État de la connexion en deux étapes du compte connecté. */
export interface TwoStepStatus {
  enabled: boolean;
  /** Date d'activation (AAAA-MM-JJ). */
  since: string | null;
  recoveryCodesLeft: number;
  /** Faux pour un compte ouvert seulement par code : aucun mot de passe à redemander. */
  hasPassword: boolean;
}

/** Clé à enregistrer dans l'application : montrée une seule fois, pendant l'activation. */
export interface TwoStepSetup {
  secret: string;
  uri: string;
}

/** Compte protégé que la direction ou l'administrateur peut débloquer. */
export interface TwoStepAccount {
  id: string;
  name: string;
  phone: string;
  title: string;
}
