import { currentPeriod } from '../school/school-years.js';
import type { Db } from '../db/db.module.js';
import { overallAverage, subjectResults } from './results.js';

/** Résultats d'un élève pour l'année en cours ; sans trimestre demandé, celui en cours. Identiques pour l'élève et ses parents. */
export async function termResults(
  db: Db,
  schoolId: string,
  studentId: string | undefined,
  asked?: string,
) {
  const { year, trimester: current } = await currentPeriod(db, schoolId);
  const trimester = asked ?? current;
  const subjects = studentId
    ? await subjectResults(db, schoolId, studentId, year, trimester)
    : [];
  return { trimester, year, average: overallAverage(subjects), subjects };
}
