import type { ClassRow, LinkRequestRow, StudentRow, TeacherRow } from '~/lib/types';

/** Données de la page « Utilisateurs » (renvoyées par le chargeur de la route). */
export interface UsersData {
  tab: 'eleves' | 'profs' | 'ratt';
  /** Élèves de la page affichée, après recherche et filtre. */
  students: StudentRow[];
  /** Élèves trouvés, toutes pages confondues. */
  found: number;
  page: number;
  pages: number;
  /** Élèves partis affichés à la place des inscrits. */
  left: boolean;
  search: string;
  classId: string;
  teachers: TeacherRow[];
  requests: LinkRequestRow[];
  classes: ClassRow[];
  /** La formule inclut les SMS (invitations, codes). */
  sms: boolean;
  selected: StudentRow | undefined;
  /** Demandes de rattachement en attente de décision. */
  pending: number;
}
