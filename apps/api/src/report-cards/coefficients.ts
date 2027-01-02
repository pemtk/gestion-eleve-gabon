import { eq } from 'drizzle-orm';
import { coefficientOf } from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import { classSubjects, schoolSubjects } from '../db/schema.js';

/** Coefficient d'une matière dans une classe : celui de la classe, sinon celui de l'école, sinon 1. */
export type CoefficientLookup = (classId: string, subject: string) => number;

export async function loadCoefficients(
  db: Executor,
  schoolId: string,
): Promise<CoefficientLookup> {
  const school = await db
    .select()
    .from(schoolSubjects)
    .where(eq(schoolSubjects.schoolId, schoolId));
  const own = await db
    .select()
    .from(classSubjects)
    .where(eq(classSubjects.schoolId, schoolId));
  const bySchool = new Map(school.map((row) => [row.name, row.coefficient]));
  const byClass = new Map(
    own.map((row) => [`${row.classId}\n${row.subject}`, row.coefficient]),
  );
  return (classId, subject) =>
    coefficientOf(bySchool.get(subject), byClass.get(`${classId}\n${subject}`));
}
