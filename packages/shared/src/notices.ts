/**
 * Modèles de notifications bilingues (français / sango).
 *
 * ⚠️ Les textes sango sont des BROUILLONS : ils doivent être validés et corrigés
 * par un locuteur natif centrafricain avant tout usage réel. La structure ci-dessous
 * est prête ; seuls les libellés `sg` sont susceptibles de changer.
 *
 * Les fichiers audio enregistrés (voix) portent le même `NoticeKind` : l'application
 * mobile peut jouer `<kind>.sg.mp3` quand l'utilisateur préfère le sango.
 */

export const NOTICE_LOCALES = ['fr', 'sg'] as const;
export type NoticeLocale = (typeof NOTICE_LOCALES)[number];
export const DEFAULT_LOCALE: NoticeLocale = 'fr';

export type NoticeKind =
  | 'absence'
  | 'late'
  | 'grade_student'
  | 'grade_parent'
  | 'report_card_student'
  | 'report_card_parent'
  | 'fee_paid'
  | 'fee_reminder'
  | 'task_due_student'
  | 'task_due_parent'
  | 'inactive'
  | 'announcement'
  | 'task_new_student'
  | 'task_new_parent'
  | 'link_accepted'
  | 'link_refused'
  | 'reward_reached'
  | 'case_received'
  | 'case_new'
  | 'absence_corrected'
  | 'staff_leave_requested'
  | 'staff_leave_decided'
  | 'staff_absence'
  | 'staff_payroll_ready'
  | 'staff_payslip'
  | 'staff_paid'
  | 'staff_loan_changed'
  | 'staff_loan_due'
  | 'staff_contract_action'
  | 'staff_hours_to_validate'
  | 'staff_change_requested'
  | 'staff_change_decided'
  | 'staff_application'
  | 'staff_interview';

/** Icône (Lucide) de chaque notification : listée ici pour être incluse dans l'application. */
export const NOTICE_ICONS: Record<NoticeKind, string> = {
  absence: 'user-x',
  late: 'user-x',
  grade_student: 'award',
  grade_parent: 'award',
  report_card_student: 'file-text',
  report_card_parent: 'file-text',
  fee_paid: 'hand-coins',
  fee_reminder: 'wallet',
  task_due_student: 'clock',
  task_due_parent: 'clock',
  inactive: 'moon',
  announcement: 'megaphone',
  task_new_student: 'book-open',
  task_new_parent: 'book-open',
  link_accepted: 'circle-check',
  link_refused: 'circle-x',
  reward_reached: 'gift',
  case_received: 'shield',
  case_new: 'shield',
  absence_corrected: 'user-check',
  staff_leave_requested: 'calendar-off',
  staff_leave_decided: 'calendar-off',
  staff_absence: 'user-x',
  staff_payroll_ready: 'wallet',
  staff_payslip: 'wallet',
  staff_paid: 'hand-coins',
  staff_loan_changed: 'hand-coins',
  staff_loan_due: 'hand-coins',
  staff_contract_action: 'file-text',
  staff_hours_to_validate: 'clock',
  staff_change_requested: 'pencil',
  staff_change_decided: 'pencil',
  staff_application: 'user-search',
  staff_interview: 'user-search',
};

export interface NoticeParams {
  firstName?: string;
  date?: string;
  subject?: string;
  label?: string;
  /** Montant déjà mis en forme. */
  amount?: string;
  title?: string;
  due?: string;
  /** Auteur d'une annonce. */
  from?: string;
  /** Nom complet de l'enfant d'une demande de rattachement. */
  child?: string;
  /** Membre du personnel concerné. */
  person?: string;
  /** Mois de paie ou de cours, en toutes lettres. */
  month?: string;
  /** Nouvel état d'une demande ou d'un contrat. */
  status?: string;
}

type Template = (p: NoticeParams) => string;

const fr: Record<NoticeKind, Template> = {
  absence: (p) => `${p.firstName} a été signalé absent le ${p.date}.`,
  late: (p) => `${p.firstName} a été signalé en retard le ${p.date}.`,
  grade_student: (p) => `Nouvelle note : ${p.subject}, publiée (${p.label}).`,
  grade_parent: (p) => `Nouvelle note pour ${p.firstName} : ${p.subject} (${p.label}).`,
  report_card_student: (p) => `Ton bulletin est disponible (${p.label}).`,
  fee_paid: (p) => `Paiement reçu pour ${p.firstName} : ${p.amount}. Le reçu est disponible.`,
  fee_reminder: (p) => `Frais de scolarité en retard pour ${p.firstName} : ${p.amount} à régler.`,
  report_card_parent: (p) => `Bulletin disponible pour ${p.firstName} (${p.label}).`,
  task_due_student: (p) => `« ${p.title} » (${p.subject}) est à rendre ${p.due}.`,
  task_due_parent: (p) => `${p.firstName} n’a pas encore fait « ${p.title} » (${p.due}).`,
  inactive: (p) => `${p.firstName} n’a eu aucune activité depuis 3 jours.`,
  announcement: (p) => `${p.from} : ${p.title}`,
  task_new_student: (p) => `Nouvelle tâche : « ${p.title} » (${p.subject}), à faire pour ${p.due}.`,
  task_new_parent: (p) =>
    `Nouvelle tâche pour ${p.firstName} : « ${p.title} » (${p.subject}), à faire pour ${p.due}.`,
  link_accepted: (p) => `L’école a validé votre rattachement à ${p.child}.`,
  link_refused: (p) =>
    `L’école a refusé votre rattachement à ${p.child}. Contactez-la si c’est une erreur.`,
  reward_reached: (p) => `${p.firstName} a atteint l’objectif de la récompense « ${p.title} ».`,
  case_received: () => 'Votre signalement a été reçu : l’école le prend en charge.',
  case_new: () => 'Un nouveau signalement confidentiel attend votre accusé de réception.',
  absence_corrected: (p) =>
    `L’école a corrigé l’appel du ${p.date} : ${p.firstName} est noté ${p.status}${p.label ? ` (${p.label.toLowerCase()})` : ''}.`,
  staff_leave_requested: (p) => `${p.person} demande un congé (${p.date}).`,
  staff_leave_decided: (p) => `Votre congé (${p.date}) est au statut « ${p.status} ».`,
  staff_absence: (p) => `Vous êtes noté absent le ${p.date}, sans justificatif.`,
  staff_payroll_ready: (p) => `La paie de ${p.month} est préparée : elle attend votre validation.`,
  staff_payslip: (p) => `Votre bulletin de ${p.month} est disponible.`,
  staff_paid: (p) => `Un versement de salaire a été enregistré (${p.month}).`,
  staff_loan_changed: (p) => `Votre ${p.label} est au statut « ${p.status} ».`,
  staff_loan_due: (p) => `Une échéance (${p.label}) est prévue sur votre paie de ${p.month}.`,
  staff_contract_action: (p) => `Contrat de ${p.person} : ${p.status}.`,
  staff_hours_to_validate: (p) => `Des heures de cours de ${p.month} attendent votre validation.`,
  staff_change_requested: (p) => `${p.person} demande une modification de ses coordonnées.`,
  staff_change_decided: (p) => `L’école a ${p.status} votre demande de modification.`,
  staff_application: (p) => `Nouvelle candidature : ${p.person} (${p.title}).`,
  staff_interview: (p) => `Entretien avec ${p.person} le ${p.date}.`,
};

// BROUILLONS sango — à faire valider par un locuteur natif avant mise en production.
// Les modèles absents ici sont affichés en français tant qu'ils n'ont pas été traduits par un locuteur.
const sg: Partial<Record<NoticeKind, Template>> = {
  absence: (p) => `${p.firstName} a yeke na ekole ape lâ ge (${p.date}).`,
  late: (p) => `${p.firstName} a si na ekole na peko lâ ge (${p.date}).`,
  grade_student: (p) => `Note ti ${p.subject} a si (${p.label}).`,
  grade_parent: (p) => `Note ti molenge ti mo ${p.firstName} a si : ${p.subject} (${p.label}).`,
  task_due_student: (p) => `Kua « ${p.title} » (${p.subject}) a hûnzo ${p.due}.`,
  task_due_parent: (p) => `${p.firstName} a sara kua « ${p.title} » ape (${p.due}).`,
  inactive: (p) => `${p.firstName} a sara kua na ekole ape depuis lâ ota.`,
};

/** Texte de la notification dans la langue de l'utilisateur (repli sur le français si manquant). */
export function renderNotice(
  kind: NoticeKind,
  locale: string | null | undefined,
  params: NoticeParams,
): string {
  const template = (locale === 'sg' && sg[kind]) || fr[kind];
  // Une date abrégée en fin de phrase (« 30 déc. ») apporte déjà son point.
  return template(params).replace(/\.\.$/, '.');
}

/** Onglet de « Mon dossier » où mène une notification adressée à un membre du personnel ; absent pour les autres. */
export const STAFF_FILE_TAB: Partial<Record<NoticeKind, string>> = {
  staff_leave_decided: 'conges',
  staff_absence: 'presences',
  staff_payslip: 'paie',
  staff_paid: 'paie',
  staff_loan_changed: 'paie',
  staff_loan_due: 'paie',
  staff_change_decided: 'dossier',
};
