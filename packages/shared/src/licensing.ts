import { z } from 'zod';
import { dayFromIso } from './due.js';
import { longDate } from './format.js';
import { SCHOOL_PAGE_PERMISSIONS, type SchoolPermission } from './school-access.js';

/** Licence d'une installation locale : un fichier signé par l'éditeur, contrôlé sans Internet. */

/** Modules vendus séparément. La vie scolaire (classes, élèves, notes, absences) est toujours comprise. */
export const LICENSE_MODULES = {
  personnel: 'Personnel, contrats, présences et congés',
  paie: 'Paie, paiements, avances et prêts',
  recrutement: 'Recrutement',
} as const;
export type LicenseModule = keyof typeof LICENSE_MODULES;
export const LICENSE_MODULE_KEYS = Object.keys(LICENSE_MODULES) as [
  LicenseModule,
  ...LicenseModule[],
];

const day = z.iso.date('Date invalide.');

/** Conditions choisies par l'éditeur à l'émission ou au renouvellement. */
const licenseFields = z.object({
  client: z.string().trim().min(2, 'Indiquez le nom du client.').max(150),
  /** Identifiant affiché par l'installation du client : la licence ne marche que sur elle. */
  installationId: z.uuid(
    'Identifiant d’installation invalide : recopiez celui que le client voit.',
  ),
  startsAt: day,
  expiresAt: day,
  /** Jours pendant lesquels tout continue de marcher après l'expiration. */
  graceDays: z.coerce.number().int().min(0).max(180).default(30),
  /** Comptes hors élèves et parents ; null = sans limite. */
  maxUsers: z.coerce.number().int().min(1).max(100_000).nullable().default(null),
  modules: z.array(z.enum(LICENSE_MODULE_KEYS)).default([]),
  /** Dernière version majeure autorisée (1 = toutes les versions 1.x) ; null = toutes. */
  maxVersion: z.coerce.number().int().min(0).max(999).nullable().default(null),
});

export const licenseInputSchema = licenseFields.superRefine((license, ctx) => {
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  if (license.expiresAt <= license.startsAt)
    issue('expiresAt', 'La fin de la licence doit suivre son début.');
  if (license.modules.length && !license.modules.includes('personnel'))
    issue('modules', 'La paie et le recrutement ont besoin du module Personnel.');
});
export type LicenseInput = z.infer<typeof licenseInputSchema>;

/** Contenu signé du fichier de licence. */
export const licensePayloadSchema = licenseFields.extend({
  v: z.literal(1),
  id: z.string().min(1),
  issuedAt: z.iso.datetime(),
});
export type LicensePayload = z.infer<typeof licensePayloadSchema>;

/** Fichier de licence : « SCOVIA1.contenu.signature », en une seule ligne de texte. */
export const LICENSE_PREFIX = 'SCOVIA1';
export const licenseCodeSchema = z.object({
  code: z
    .string()
    .transform((code) => code.replace(/\s/g, ''))
    .refine((code) => /^SCOVIA1\.[\w-]+\.[\w-]+$/.test(code), {
      message: 'Ce fichier n’est pas une licence Scovia.',
    }),
});

export type LicenseStatus = 'Absente' | 'En attente' | 'Active' | 'À renouveler' | 'Expirée';

/** État de la licence d'une installation, à un jour donné. */
export interface LicenseState {
  status: LicenseStatus;
  /** Faux = consultation seule : rien n'est effacé, mais rien ne s'enregistre. */
  writable: boolean;
  /** Jours avant l'expiration (négatif après) ; null sans licence. */
  daysLeft: number | null;
  /** La licence ne couvre pas la version installée. */
  versionTooRecent: boolean;
}

const dayOf = (iso: string) => longDate(dayFromIso(iso));
const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export function licenseState(
  license: LicensePayload | null,
  today: string,
  version?: string | null,
): LicenseState {
  const closed = { writable: false, versionTooRecent: false };
  if (!license) return { ...closed, status: 'Absente', daysLeft: null };
  const daysLeft = daysBetween(today, license.expiresAt);
  if (today < license.startsAt) return { ...closed, status: 'En attente', daysLeft };
  if (daysLeft < -license.graceDays) return { ...closed, status: 'Expirée', daysLeft };
  const major = Number.parseInt(version ?? '', 10);
  const versionTooRecent = license.maxVersion !== null && major > license.maxVersion;
  return {
    status: daysLeft < 0 ? 'À renouveler' : 'Active',
    writable: !versionTooRecent,
    daysLeft,
    versionTooRecent,
  };
}

/** Fin proposée : un an après ce jour. */
export const oneYearAfter = (iso: string): string => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
};

/** À partir de quand prévenir la direction et l'administrateur. */
const WARNING_DAYS = 30;

/** Message du bandeau ; `manager` = la direction et l'administrateur, seuls prévenus avant le blocage. */
export function licenseNotice(
  state: LicenseState,
  license: LicensePayload | null,
  manager: boolean,
): string | null {
  const readOnly = 'consultation seule. Les données sont conservées et restent lisibles.';
  if (state.versionTooRecent)
    return `La licence ne couvre pas cette version de Scovia : ${readOnly}`;
  if (state.status === 'Absente') return `Aucune licence n’est installée : ${readOnly}`;
  if (state.status === 'En attente')
    return `La licence commence le ${dayOf(license!.startsAt)} : ${readOnly}`;
  if (state.status === 'Expirée') return `La licence a expiré : ${readOnly}`;
  if (!manager || state.daysLeft === null || state.daysLeft > WARNING_DAYS) return null;
  if (state.daysLeft >= 0)
    return `La licence expire le ${dayOf(license!.expiresAt)} : pensez à la renouveler.`;
  const left = license!.graceDays + state.daysLeft;
  return left > 0
    ? `La licence a expiré le ${dayOf(license!.expiresAt)}. Encore ${left} jour${left > 1 ? 's' : ''} avant la consultation seule.`
    : `La licence a expiré le ${dayOf(license!.expiresAt)}. Dernier jour avant la consultation seule.`;
}

/** Module qui contient ce droit ; null = compris dans toute licence. */
export function moduleOfPermission(permission: SchoolPermission): LicenseModule | null {
  if (permission === 'recruitment.manage') return 'recrutement';
  if (/^(payroll|payments|loans|bank)\./.test(permission)) return 'paie';
  return /^(staff|salary|contracts|attendance|leave|hours)\./.test(permission) ? 'personnel' : null;
}

/** Une page d'un module non compris n'apparaît pas dans le menu. */
export function pageInLicense(page: string, modules: readonly LicenseModule[]): boolean {
  const permissions = [SCHOOL_PAGE_PERMISSIONS[page.split('?')[0]!] ?? []].flat();
  return (
    !permissions.length ||
    permissions.some((permission) => {
      const module = moduleOfPermission(permission);
      return !module || modules.includes(module);
    })
  );
}
