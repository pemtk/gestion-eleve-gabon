import { and, asc, eq, inArray } from 'drizzle-orm';
import { weightedAverage } from '@sge/shared';
import type { Db } from '../db/db.module.js';
import { evaluations, grades } from '../db/schema.js';
import { loadCoefficients } from './coefficients.js';

export interface TermSubject {
  subject: string;
  coefficient: number;
  average: number;
}
export interface TermAverages {
  subjects: TermSubject[];
  average: number;
}
/** Moyennes d'une année : élève, puis trimestre. */
export type GradeBook = Map<string, Map<string, TermAverages>>;

/** Calcule les moyennes de plusieurs élèves sur une année, avec les mêmes règles que leurs résultats dans l'application. */
export async function loadGradeBook(
  db: Db,
  schoolId: string,
  year: string,
  studentIds: string[],
): Promise<GradeBook> {
  const book: GradeBook = new Map();
  if (!studentIds.length) return book;
  const rows = await db
    .select({
      studentId: grades.studentId,
      value: grades.value,
      coefficient: evaluations.coefficient,
      subject: evaluations.subject,
      classId: evaluations.classId,
      trimester: evaluations.trimester,
    })
    .from(grades)
    .innerJoin(evaluations, eq(evaluations.id, grades.evaluationId))
    .where(
      and(
        eq(evaluations.schoolId, schoolId),
        eq(evaluations.year, year),
        inArray(grades.studentId, studentIds),
      ),
    )
    .orderBy(asc(evaluations.heldOn), asc(evaluations.createdAt));
  const coefficientFor = await loadCoefficients(db, schoolId);
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = [row.studentId, row.trimester, row.subject].join('\n');
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  for (const group of groups.values()) {
    const last = group.at(-1)!;
    const terms = book.get(last.studentId) ?? new Map<string, TermAverages>();
    const term = terms.get(last.trimester) ?? { subjects: [], average: 0 };
    term.subjects.push({
      subject: last.subject,
      coefficient: coefficientFor(last.classId, last.subject),
      average: weightedAverage(group) ?? 0,
    });
    terms.set(last.trimester, term);
    book.set(last.studentId, terms);
  }
  for (const terms of book.values())
    for (const term of terms.values()) {
      term.subjects.sort(
        (a, b) =>
          b.coefficient - a.coefficient ||
          a.subject.localeCompare(b.subject, 'fr'),
      );
      term.average =
        weightedAverage(
          term.subjects.map((s) => ({
            value: s.average,
            coefficient: s.coefficient,
          })),
        ) ?? 0;
    }
  return book;
}
