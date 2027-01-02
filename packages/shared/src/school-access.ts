import { z } from 'zod';
import { inviteSchema } from './validation.js';

/** Droits d'un accès limité à l'espace établissement. Tout ce qui n'est pas listé ici reste réservé à la direction. */
export const SCHOOL_PERMISSIONS = {
  'staff.read': 'Consulter les dossiers du personnel',
  'staff.write': 'Créer et modifier un dossier, ajouter des documents',
  'staff.archive': 'Enregistrer un départ ou un retour',
  'staff.settings': 'Gérer les campus, les départements et le délai d’alerte',
  'recruitment.manage': 'Gérer les postes à pourvoir, les candidatures et les entretiens',
  'salary.read': 'Consulter les contrats et les salaires',
  'bank.manage': 'Consulter et modifier les coordonnées bancaires du personnel',
  'contracts.write': 'Ajouter, signer ou rompre un contrat',
  'payroll.prepare': 'Préparer la paie, ses rubriques et lire les bulletins',
  'payroll.validate': 'Valider, clôturer ou rouvrir une paie',
  'payments.write': 'Enregistrer les paiements, versements et remboursements',
  'loans.manage': 'Enregistrer et consulter les avances et prêts',
  'loans.approve': 'Accorder, refuser ou reporter une avance ou un prêt',
  'attendance.write': 'Pointer les présences du personnel',
  'leave.request': 'Enregistrer et vérifier les demandes de congé',
  'leave.approve': 'Approuver les congés et ajuster les soldes',
  'hours.validate': 'Suivre les cours donnés et valider les heures',
  'fees.collect': 'Encaisser la scolarité, remettre les reçus et suivre les impayés',
  'fees.manage': 'Régler les tarifs, accorder une réduction ou annuler un encaissement',
  studies: 'Gérer classes, affectations, emplois du temps, absences et résultats',
  'users.manage': 'Gérer les comptes des élèves, enseignants et parents',
  'cases.manage': 'Traiter les signalements confidentiels (référent vie scolaire)',
  communication: 'Envoyer des annonces et répondre aux messages de l’école',
} as const;
export type SchoolPermission = keyof typeof SCHOOL_PERMISSIONS;
export const SCHOOL_PERMISSION_KEYS = Object.keys(SCHOOL_PERMISSIONS) as [
  SchoolPermission,
  ...SchoolPermission[],
];

/** Un droit peut en supposer un autre (modifier un dossier suppose de pouvoir le consulter). */
const REQUIRES: Partial<Record<SchoolPermission, SchoolPermission[]>> = {
  'staff.write': ['staff.read'],
  'staff.archive': ['staff.read'],
  'staff.settings': ['staff.read'],
  'recruitment.manage': ['staff.read'],
  'salary.read': ['staff.read'],
  'bank.manage': ['salary.read'],
  'contracts.write': ['salary.read'],
  'payroll.prepare': ['salary.read'],
  'payroll.validate': ['payroll.prepare'],
  'payments.write': ['payroll.prepare', 'loans.manage'],
  'loans.manage': ['salary.read'],
  'fees.manage': ['fees.collect'],
  'loans.approve': ['loans.manage'],
  'attendance.write': ['staff.read'],
  'leave.request': ['staff.read'],
  'leave.approve': ['leave.request'],
};
/** Droits qui peuvent se limiter à un campus : seuls les dossiers du personnel y sont rattachés. */
const CAMPUS_PERMISSIONS: SchoolPermission[] = [
  'staff.read',
  'staff.write',
  'staff.archive',
  'salary.read',
  'contracts.write',
  'attendance.write',
  'leave.request',
  'leave.approve',
];

export const FULL_ACCESS_PROFILE = 'Directeur général';
/** Profils proposés et leurs droits de départ, que l'école peut ajuster. */
export const SCHOOL_PROFILES = {
  [FULL_ACCESS_PROFILE]: [...SCHOOL_PERMISSION_KEYS],
  'Responsable RH': [
    'staff.read',
    'staff.write',
    'staff.archive',
    'staff.settings',
    'recruitment.manage',
    'salary.read',
    'bank.manage',
    'contracts.write',
    'attendance.write',
    'leave.request',
    'leave.approve',
  ],
  Comptable: [
    'staff.read',
    'salary.read',
    'bank.manage',
    'payroll.prepare',
    'payments.write',
    'loans.manage',
    'fees.collect',
    'fees.manage',
  ],
  Censeur: ['hours.validate', 'studies'],
  'Responsable de campus': ['staff.read', 'staff.write', 'attendance.write', 'leave.request'],
  'Référent vie scolaire': ['cases.manage'],
  Secrétariat: ['users.manage', 'communication'],
} satisfies Record<string, SchoolPermission[]>;
export type SchoolProfile = keyof typeof SCHOOL_PROFILES;
export const SCHOOL_PROFILE_NAMES = Object.keys(SCHOOL_PROFILES) as [
  SchoolProfile,
  ...SchoolProfile[],
];

/** Ajoute les droits que supposent ceux qui sont cochés, dans l'ordre d'affichage. */
export function withRequired(permissions: readonly SchoolPermission[]): SchoolPermission[] {
  const all = new Set(permissions);
  // Un ensemble se parcourt aussi sur les éléments ajoutés en cours de route : les droits indirects suivent.
  for (const permission of all) for (const needed of REQUIRES[permission] ?? []) all.add(needed);
  return SCHOOL_PERMISSION_KEYS.filter((permission) => all.has(permission));
}

const accessFields = z.object({
  profile: z.enum(SCHOOL_PROFILE_NAMES),
  permissions: z.array(z.enum(SCHOOL_PERMISSION_KEYS)).default([]),
  /** Accès limité au personnel d'un campus ; null = toute l'école. */
  campusId: z.string().min(1).nullable().default(null),
});
type AccessFields = z.infer<typeof accessFields>;

const checkAccess = (access: AccessFields, ctx: z.RefinementCtx) => {
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  const full = access.profile === FULL_ACCESS_PROFILE;
  if (!full && !access.permissions.length) issue('permissions', 'Choisissez au moins un droit.');
  if (access.profile === 'Responsable de campus' && !access.campusId)
    issue('campusId', 'Choisissez le campus de cette personne.');
  if (!access.campusId) return;
  if (full) issue('campusId', 'Un directeur général accède à toute l’école.');
  else if (access.permissions.some((permission) => !CAMPUS_PERMISSIONS.includes(permission)))
    issue('permissions', 'Un accès limité à un campus ne porte que sur le personnel.');
};
const complete = <T extends AccessFields>(access: T): T => ({
  ...access,
  permissions:
    access.profile === FULL_ACCESS_PROFILE
      ? [...SCHOOL_PERMISSION_KEYS]
      : withRequired(access.permissions),
});

export const schoolAccessSchema = accessFields.superRefine(checkAccess).transform(complete);
export const schoolAccessInviteSchema = inviteSchema
  .pick({ name: true, phone: true })
  .extend(accessFields.shape)
  .superRefine(checkAccess)
  .transform(complete);

/** Accès effectif de la personne connectée à l'espace établissement. */
export interface SchoolAccess {
  /** Direction : aucun droit n'est limité. */
  full: boolean;
  permissions: SchoolPermission[];
  campusId: string | null;
}
export const FULL_SCHOOL_ACCESS: SchoolAccess = {
  full: true,
  permissions: [...SCHOOL_PERMISSION_KEYS],
  campusId: null,
};

/** Droit nécessaire pour chaque page de l'espace établissement ; une page absente est réservée à la direction. */
export const SCHOOL_PAGE_PERMISSIONS: Record<string, SchoolPermission | SchoolPermission[]> = {
  // Un rapport au moins s'ouvre avec l'un de ces droits ; chaque rapport vérifie le sien.
  '/ecole/rapports': ['staff.read', 'hours.validate'],
  '/ecole/utilisateurs': 'users.manage',
  '/ecole/personnel': 'staff.read',
  '/ecole/recrutement': 'recruitment.manage',
  '/ecole/paie': 'payroll.prepare',
  '/ecole/avances': 'loans.manage',
  '/ecole/presences': 'attendance.write',
  '/ecole/conges': 'leave.request',
  '/ecole/heures': 'hours.validate',
  '/ecole/configuration': 'studies',
  '/ecole/emplois-du-temps': 'studies',
  '/ecole/absences': 'studies',
  '/ecole/resultats': 'studies',
  '/ecole/bulletins': 'studies',
  '/ecole/scolarite': 'fees.collect',
  '/ecole/vie-scolaire': 'cases.manage',
  '/ecole/annonces': 'communication',
  '/ecole/messages': 'communication',
};
/** Pages personnelles : ouvertes à tout compte de l'établissement, quels que soient ses droits. */
const PERSONAL_PAGES = ['/ecole/mon-dossier', '/ecole/notifications'];
export function canOpenPage(access: SchoolAccess, to: string): boolean {
  if (access.full) return true;
  const page = to.split('?')[0]!;
  if (PERSONAL_PAGES.includes(page)) return true;
  return [SCHOOL_PAGE_PERMISSIONS[page] ?? []]
    .flat()
    .some((permission) => access.permissions.includes(permission));
}

/** Ligne de la page « Accès ». */
export interface SchoolAccessRow {
  id: string;
  name: string;
  phone: string;
  profile: string;
  permissions: SchoolPermission[];
  campusId: string | null;
  campus: string | null;
  status: 'Activé' | 'Invitation envoyée' | 'Retiré';
  /** Faux pour la direction d'origine et pour soi-même : ces accès ne se modifient pas ici. */
  editable: boolean;
}
