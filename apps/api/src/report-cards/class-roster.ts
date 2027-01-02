import { and, desc, eq, inArray, or } from 'drizzle-orm';
import type { Db } from '../db/db.module.js';
import { evaluations, grades, students } from '../db/schema.js';

/**
 * Élèves d'une classe pour une année. Année en cours : les élèves inscrits dans la classe.
 * Année passée, ou élève parti depuis : ceux dont la dernière note de l'année vient de cette classe.
 */
export async function classRoster(
  db: Db,
  schoolId: string,
  classId: string,
  year: string,
  isCurrent: boolean,
) {
  const graded = await db
    .selectDistinct({ id: grades.studentId })
    .from(grades)
    .innerJoin(evaluations, eq(evaluations.id, grades.evaluationId))
    .where(
      and(
        eq(evaluations.schoolId, schoolId),
        eq(evaluations.classId, classId),
        eq(evaluations.year, year),
      ),
    );
  const ids = graded.map((row) => row.id);
  const latest = new Map<string, string>();
  if (ids.length)
    for (const row of await db
      .select({ id: grades.studentId, classId: evaluations.classId })
      .from(grades)
      .innerJoin(evaluations, eq(evaluations.id, grades.evaluationId))
      .where(
        and(
          eq(evaluations.schoolId, schoolId),
          eq(evaluations.year, year),
          inArray(grades.studentId, ids),
        ),
      )
      .orderBy(desc(evaluations.heldOn), desc(evaluations.createdAt)))
      if (!latest.has(row.id)) latest.set(row.id, row.classId);
  const candidates = await db
    .select()
    .from(students)
    .where(
      and(
        eq(students.schoolId, schoolId),
        or(
          isCurrent ? eq(students.classId, classId) : undefined,
          inArray(students.id, ids.length ? ids : ['']),
        ),
      ),
    )
    .orderBy(students.lastName, students.firstName);
  return candidates.filter((student) =>
    isCurrent && student.classId
      ? student.classId === classId
      : latest.get(student.id) === classId,
  );
}
