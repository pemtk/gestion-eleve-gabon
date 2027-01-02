import type { SCHOOL_YEAR } from '@sge/shared';

/** Année scolaire enregistrée ; une seule est active. */
export type Year = typeof SCHOOL_YEAR & { id: string };
/** Valeurs de départ du formulaire ; sans identifiant pour une nouvelle année. */
export type YearDraft = Omit<Year, 'id' | 'active'> & { id?: string };

export type Assignment = {
  id: string;
  teacherId: string;
  classId: string;
  teacher: string;
  className: string;
  subject: string;
  year: string;
  principal: boolean;
};
