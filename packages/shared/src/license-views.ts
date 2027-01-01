import { z } from 'zod';
import type { LicensePayload, LicenseState, LicenseStatus } from './licensing.js';

/** Écrans autour de la licence : registre de l'éditeur, page « Installation » et codes d'activation. */

/* ---- Registre de l'éditeur ---- */
export const LICENSE_DECISIONS = ['Active', 'Suspendue', 'Révoquée'] as const;
export type LicenseDecision = (typeof LICENSE_DECISIONS)[number];
export const licenseDecisionSchema = z.object({ decision: z.enum(LICENSE_DECISIONS) });

export interface IssuedLicense extends LicensePayload {
  /** Décision de l'éditeur, sinon état selon les dates ; « Remplacée » après un renouvellement. */
  status: LicenseStatus | LicenseDecision | 'Remplacée';
  /** Texte du fichier à envoyer ; null si la licence est suspendue ou révoquée. */
  code: string | null;
}
export interface LicenseRegister {
  /** Faux tant que la clé de signature n'est pas configurée sur le serveur. */
  ready: boolean;
  licenses: IssuedLicense[];
}

/* ---- Installation locale ---- */
/** Écrit par le script de sauvegarde du serveur, relu par l'application. */
export const backupReportSchema = z.object({
  at: z.iso.datetime(),
  ok: z.boolean(),
  /** Copie sur le second support. */
  second: z.enum(['faite', 'échec', 'non configurée']),
  message: z.string().max(300).default(''),
});
export type BackupReport = z.infer<typeof backupReportSchema>;

export interface InstallationView {
  installationId: string;
  version: string | null;
  license: LicensePayload | null;
  state: LicenseState;
  usedSeats: number;
  backup: BackupReport | null;
}
export interface LicenseNoticeView {
  message: string | null;
  readOnly: boolean;
}

/* ---- Codes d'activation remis en main propre (serveur sans SMS) ---- */
export interface ActivationAccount {
  id: string;
  name: string;
  phone: string;
  title: string;
  activated: boolean;
}
export interface ActivationCode {
  code: string;
  expiresAt: string;
}
