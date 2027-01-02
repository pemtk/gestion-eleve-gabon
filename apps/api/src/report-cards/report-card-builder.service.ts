import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, between, eq, inArray } from 'drizzle-orm';
import {
  rankOf,
  roundAverage,
  trimesterLabel,
  TRIMESTERS,
  weightedAverage,
  type ReportCardContent,
  type Trimester,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import {
  assignments,
  attendanceRecords,
  classes,
  reportCards,
  schoolYears,
  subjectRemarks,
  teachers,
} from '../db/schema.js';
import { classRoster } from './class-roster.js';
import { loadGradeBook, type GradeBook } from './grade-book.js';

export interface ReportCardScope {
  schoolId: string;
  classId: string;
  year: string;
  trimester: Trimester;
}
type Student = Awaited<ReturnType<typeof classRoster>>[number];
export interface BuiltReportCard {
  student: Student;
  card: typeof reportCards.$inferSelect | undefined;
  /** Bulletin calculé avec les notes actuelles ; null sans aucune note sur le trimestre. */
  content: ReportCardContent | null;
}

const spread = (values: number[]) => ({
  classAverage: roundAverage(
    values.reduce((sum, value) => sum + value, 0) / values.length,
  ),
  lowest: Math.min(...values),
  highest: Math.max(...values),
});
const frenchDate = (iso: string) => iso.split('-').reverse().join('/');

/** Calcule les bulletins d'une classe pour un trimestre : moyennes, rangs, absences et appréciations. */
@Injectable()
export class ReportCardBuilder {
  constructor(@Inject(DB) private readonly db: Db) {}

  async build(scope: ReportCardScope): Promise<BuiltReportCard[]> {
    const { schoolId, classId, year, trimester } = scope;
    const [group] = await this.db
      .select()
      .from(classes)
      .where(and(eq(classes.id, classId), eq(classes.schoolId, schoolId)));
    if (!group) throw new NotFoundException('Classe introuvable.');
    const [schoolYear] = await this.db
      .select()
      .from(schoolYears)
      .where(
        and(eq(schoolYears.schoolId, schoolId), eq(schoolYears.label, year)),
      );
    const roster = await classRoster(
      this.db,
      schoolId,
      classId,
      year,
      !!schoolYear?.active,
    );
    const ids = roster.map((student) => student.id);
    if (!ids.length) return [];
    const inTerm = (table: typeof subjectRemarks | typeof reportCards) =>
      and(
        eq(table.schoolId, schoolId),
        eq(table.year, year),
        eq(table.trimester, trimester),
        inArray(table.studentId, ids),
      );
    const [book, staff, remarks, cards, attendance] = await Promise.all([
      loadGradeBook(this.db, schoolId, year, ids),
      this.db
        .select({ subject: assignments.subject, name: teachers.name })
        .from(assignments)
        .innerJoin(teachers, eq(teachers.id, assignments.teacherId))
        .where(
          and(
            eq(assignments.schoolId, schoolId),
            eq(assignments.classId, classId),
            eq(assignments.year, year),
          ),
        ),
      this.db.select().from(subjectRemarks).where(inTerm(subjectRemarks)),
      this.db.select().from(reportCards).where(inTerm(reportCards)),
      this.attendance(
        schoolId,
        ids,
        schoolYear?.terms[TRIMESTERS.indexOf(trimester)],
      ),
    ]);
    const termOf = (id: string) => book.get(id)?.get(trimester);
    const overall = ids.flatMap((id) => termOf(id)?.average ?? []);
    const bySubject = new Map<string, number[]>();
    for (const id of ids)
      for (const { subject, average } of termOf(id)?.subjects ?? [])
        bySubject.set(subject, [...(bySubject.get(subject) ?? []), average]);

    return roster.map((student) => {
      const term = termOf(student.id);
      const card = cards.find((row) => row.studentId === student.id);
      if (!term) return { student, card, content: null };
      return {
        student,
        card,
        content: {
          student: `${student.lastName} ${student.firstName}`,
          number: student.number,
          birth: [
            student.birthDate && frenchDate(student.birthDate),
            student.birthPlace,
          ]
            .filter(Boolean)
            .join(', '),
          className: group.name,
          year,
          trimester: trimesterLabel(trimester),
          subjects: term.subjects.map((line) => {
            const values = bySubject.get(line.subject)!;
            return {
              ...line,
              teacher: staff
                .filter((row) => row.subject === line.subject)
                .map((row) => row.name)
                .join(', '),
              rank: rankOf(line.average, values),
              ...spread(values),
              remark:
                remarks.find(
                  (row) =>
                    row.studentId === student.id &&
                    row.subject === line.subject,
                )?.text ?? '',
            };
          }),
          average: term.average,
          rank: rankOf(term.average, overall),
          tied: overall.filter((value) => value === term.average).length > 1,
          ranked: overall.length,
          ...spread(overall),
          attendance: attendance?.(student.id) ?? null,
          yearly:
            trimester === TRIMESTERS.at(-1)
              ? this.yearly(book, student.id, schoolYear?.terms ?? [])
              : null,
          appreciation: card?.appreciation ?? '',
        },
      };
    });
  }

  /** Moyenne annuelle : chaque trimestre noté compte selon le coefficient réglé dans l'année scolaire. */
  private yearly(
    book: GradeBook,
    studentId: string,
    settings: { coefficient: number }[],
  ): ReportCardContent['yearly'] {
    const terms = TRIMESTERS.flatMap((trimester, index) => {
      const average = book.get(studentId)?.get(trimester)?.average;
      return average === undefined
        ? []
        : [
            {
              trimester: trimesterLabel(trimester),
              average,
              coefficient: settings[index]?.coefficient ?? 1,
            },
          ];
    });
    const average = weightedAverage(
      terms.map((term) => ({
        value: term.average,
        coefficient: term.coefficient,
      })),
    );
    return average === null
      ? null
      : {
          terms: terms.map(({ trimester, average: value }) => ({
            trimester,
            average: value,
          })),
          average,
        };
  }

  /** Absences et retards relevés pendant le trimestre ; null si l'année n'a pas de dates. */
  private async attendance(
    schoolId: string,
    ids: string[],
    term: { start: string; end: string } | undefined,
  ) {
    if (!term?.start || !term.end) return null;
    const rows = await this.db
      .select({
        studentId: attendanceRecords.studentId,
        status: attendanceRecords.status,
        justification: attendanceRecords.justification,
      })
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.schoolId, schoolId),
          inArray(attendanceRecords.studentId, ids),
          inArray(attendanceRecords.status, ['A', 'R']),
          between(attendanceRecords.date, term.start, term.end),
        ),
      );
    return (studentId: string) => {
      const own = rows.filter((row) => row.studentId === studentId);
      const absences = own.filter((row) => row.status === 'A');
      return {
        absences: absences.length,
        unjustified: absences.filter((row) => !row.justification).length,
        late: own.length - absences.length,
      };
    };
  }
}
