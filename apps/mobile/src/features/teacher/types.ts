export interface TeacherClass {
  id: string;
  name: string;
  subject: string;
  principal: boolean;
  students: number;
  /** Part des tâches faites ; null tant qu'aucune n'est publiée. */
  pct: number | null;
}

/** Ligne de l'appel d'un cours. */
export interface RollEntry {
  studentId: string;
  name: string;
  initials: string;
  status: 'P' | 'A' | 'R';
  justification: string | null;
}

/** Tâche publiée ; `dueOn` est le jour de l'échéance (AAAA-MM-JJ), `due` son libellé. */
export interface PublishedTask {
  id: string;
  title: string;
  description: string;
  due: string;
  dueOn: string;
  className: string;
}
