export interface SubjectResult {
  subject: string;
  average: number;
  coefficient: number;
  notes: { label: string; value: number; meta: string; comment: string }[];
}

/** Résultats d'un trimestre : celui en cours tant qu'aucun autre n'est choisi. */
export interface TermResults {
  trimester: string;
  average: number | null;
  subjects: SubjectResult[];
}
