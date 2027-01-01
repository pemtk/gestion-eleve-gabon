import type { TaskType } from '@sge/shared';

/** Consignes affichées à l'enseignant selon le type de tâche. */
export const TYPE_HELP: Record<
  TaskType,
  { hint: string; icon: string; desc: string; due: string; est: string }
> = {
  Cours: {
    hint: 'Support à lire ou à regarder. L’élève le marque comme lu ; ni note ni preuve demandée.',
    icon: 'book-open',
    desc: 'Résumé du cours',
    due: 'À lire avant',
    est: 'Durée de lecture',
  },
  Exercice: {
    hint: 'Entraînement : l’élève lance le minuteur, puis s’auto-évalue (« J’ai compris » / « J’ai des doutes »).',
    icon: 'pencil',
    desc: 'Consigne',
    due: 'À faire pour',
    est: 'Temps estimé',
  },
  Devoir: {
    hint: 'Travail à rendre : photo du devoir et, si vous le souhaitez, une note sur 20.',
    icon: 'file-check',
    desc: 'Sujet du devoir',
    due: 'À rendre le',
    est: 'Temps estimé',
  },
};
