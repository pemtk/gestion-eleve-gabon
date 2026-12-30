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
  | 'task_due_student'
  | 'task_due_parent'
  | 'inactive'
  | 'announcement'
  | 'task_new_student'
  | 'task_new_parent'
  | 'link_accepted'
  | 'link_refused'
  | 'reward_reached'
  | 'case_received';

/** Icône (Lucide) de chaque notification : listée ici pour être incluse dans l'application. */
export const NOTICE_ICONS: Record<NoticeKind, string> = {
  absence: 'user-x',
  late: 'user-x',
  grade_student: 'award',
  grade_parent: 'award',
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
};

export interface NoticeParams {
  firstName?: string;
  date?: string;
  subject?: string;
  label?: string;
  title?: string;
  due?: string;
  /** Auteur d'une annonce. */
  from?: string;
  /** Nom complet de l'enfant d'une demande de rattachement. */
  child?: string;
}

type Template = (p: NoticeParams) => string;

const fr: Record<NoticeKind, Template> = {
  absence: (p) => `${p.firstName} a été signalé absent le ${p.date}.`,
  late: (p) => `${p.firstName} a été signalé en retard le ${p.date}.`,
  grade_student: (p) => `Nouvelle note : ${p.subject}, publiée (${p.label}).`,
  grade_parent: (p) => `Nouvelle note pour ${p.firstName} : ${p.subject} (${p.label}).`,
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
  return template(params);
}
