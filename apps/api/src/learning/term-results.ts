import { currentPeriod } from '../school/school-years.js';
import type { Db } from '../db/db.module.js';
import { and, eq, max } from 'drizzle-orm';
import { evaluations, grades } from '../db/schema.js';
import { overallAverage, subjectResults } from './results.js';

/** Dernier trimestre de l'année où l'élève a une note : un trimestre qui commence n'affiche pas une page vide. */
async function lastGraded(
  db: Db,
  studentId: string,
  schoolId: string,
  year: string,
) {
  const [row] = await db
    .select({ trimester: max(evaluations.trimester) })
    .from(grades)
    .innerJoin(evaluations, eq(evaluations.id, grades.evaluationId))
    .where(
      and(
        eq(grades.studentId, studentId),
        eq(evaluations.schoolId, schoolId),
        eq(evaluations.year, year),
      ),
    );
  return row?.trimester ?? undefined;
}

/** Résultats d'un élève pour l'année en cours ; sans trimestre demandé, le dernier noté. Identiques pour l'élève et ses parents. */
export async function termResults(
  db: Db,
  schoolId: string,
  studentId: string | undefined,
  asked?: string,
) {
  const { year, trimester: current } = await currentPeriod(db, schoolId);
  const trimester =
    asked ??
    (studentId && (await lastGraded(db, studentId, schoolId, year))) ??
    current;
  const subjects = studentId
    ? await subjectResults(db, schoolId, studentId, year, trimester)
    : [];
  return { trimester, year, average: overallAverage(subjects), subjects };
}
