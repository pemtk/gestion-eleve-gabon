import { and, asc, desc, eq } from 'drizzle-orm';
import { formatGrade, weightedAverage } from '@sge/shared';
import type { Db } from '../db/db.module.js';
import { evaluations, grades } from '../db/schema.js';
import { loadCoefficients } from '../report-cards/coefficients.js';

export interface SubjectResult {
  subject: string;
  average: number;
  coefficient: number;
  notes: {
    label: string;
    value: number;
    meta: string;
    comment: string;
    date: string;
  }[];
}

const MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];
export const dateLabel = (iso: string) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

/**
 * Résultats publiés d'un élève pour un trimestre, matière par matière : la moyenne d'une matière pondère chaque note
 * par le coefficient de son évaluation ; la moyenne générale pondère chaque matière par son coefficient (propre à l'école).
 */
export async function subjectResults(
  db: Db,
  schoolId: string,
  studentId: string,
  year: string,
  trimester: string,
): Promise<SubjectResult[]> {
  const rows = await db
    .select({ e: evaluations, g: grades })
    .from(grades)
    .innerJoin(evaluations, eq(evaluations.id, grades.evaluationId))
    .where(
      and(
        eq(grades.studentId, studentId),
        eq(evaluations.schoolId, schoolId),
        eq(evaluations.year, year),
        eq(evaluations.trimester, trimester),
      ),
    )
    .orderBy(asc(evaluations.heldOn), asc(evaluations.createdAt));
  const coefs = await loadCoefficients(db, schoolId);
  const bySubject = new Map<string, typeof rows>();
  for (const r of rows)
    bySubject.set(r.e.subject, [...(bySubject.get(r.e.subject) ?? []), r]);
  const out = [...bySubject.entries()].map(([subject, list]) => {
    const average = weightedAverage(
      list.map((r) => ({ value: r.g.value, coefficient: r.e.coefficient })),
    );
    return {
      subject,
      // Après un changement de classe, la dernière classe notée décide.
      coefficient: coefs(list.at(-1)!.e.classId, subject),
      average: average ?? 0,
      notes: list.map((r) => ({
        label: r.e.label,
        value: r.g.value,
        meta: `${dateLabel(r.e.heldOn)} · coef. ${r.e.coefficient}`,
        comment: r.g.comment,
        date: r.e.heldOn,
      })),
    };
  });
  // Matières les plus lourdes d'abord (coefficient), puis par ordre alphabétique.
  return out.sort(
    (a, b) =>
      b.coefficient - a.coefficient || a.subject.localeCompare(b.subject, 'fr'),
  );
}

/** Résultats du trimestre de la note la plus récente (et non toujours du premier). */
export async function latestSubjectResults(
  db: Db,
  schoolId: string,
  studentId: string,
): Promise<SubjectResult[]> {
  const [last] = await db
    .select({ year: evaluations.year, trimester: evaluations.trimester })
    .from(grades)
    .innerJoin(evaluations, eq(evaluations.id, grades.evaluationId))
    .where(
      and(eq(grades.studentId, studentId), eq(evaluations.schoolId, schoolId)),
    )
    .orderBy(desc(evaluations.heldOn), desc(evaluations.createdAt))
    .limit(1);
  return last
    ? subjectResults(db, schoolId, studentId, last.year, last.trimester)
    : [];
}

/** « Dernières notes » : la dernière note de chaque matière, les plus récentes d'abord. */
export function recentGrades(subjects: SubjectResult[], limit = 2) {
  return subjects
    .map((s) => ({ subject: s.subject, ...s.notes.at(-1)! }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit)
    .map((n) => ({ subject: n.subject, value: n.value, comment: n.comment }));
}

export function overallAverage(subjects: SubjectResult[]): number | null {
  return weightedAverage(
    subjects.map((s) => ({ value: s.average, coefficient: s.coefficient })),
  );
}

export { formatGrade };
