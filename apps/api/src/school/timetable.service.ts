import { Inject, Injectable } from '@nestjs/common';
import { asc, eq, inArray, and } from 'drizzle-orm';
import { timetableSort, type TimetableEntry } from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import {
  classes,
  teachers,
  timetableCancellations,
  timetableEntries,
} from '../db/schema.js';

/** Lecture des grilles d'emploi du temps, partagée entre l'administration et les vues (enseignant, élève, parent). */
@Injectable()
export class TimetableService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Créneaux d'une classe (récurrents et datés), avec l'enseignant et les annulations. */
  async entriesForClass(
    schoolId: string,
    classId: string,
  ): Promise<TimetableEntry[]> {
    const rows = await this.db
      .select({ e: timetableEntries, teacherName: teachers.name })
      .from(timetableEntries)
      .leftJoin(
        teachers,
        and(
          eq(teachers.id, timetableEntries.teacherId),
          eq(teachers.schoolId, timetableEntries.schoolId),
        ),
      )
      .where(
        and(
          eq(timetableEntries.schoolId, schoolId),
          eq(timetableEntries.classId, classId),
        ),
      )
      .orderBy(asc(timetableEntries.startTime));
    return this.withCancellations(
      rows.map((r) => this.map(r.e, classId, r.teacherName)),
    );
  }

  /** Créneaux assurés par un enseignant, toutes classes confondues, avec le nom de chaque classe. */
  async entriesForTeacher(
    schoolId: string,
    teacherId: string,
  ): Promise<TimetableEntry[]> {
    const rows = await this.db
      .select({
        e: timetableEntries,
        className: classes.name,
        teacherName: teachers.name,
      })
      .from(timetableEntries)
      .innerJoin(classes, eq(classes.id, timetableEntries.classId))
      .leftJoin(teachers, eq(teachers.id, timetableEntries.teacherId))
      .where(
        and(
          eq(timetableEntries.schoolId, schoolId),
          eq(timetableEntries.teacherId, teacherId),
        ),
      )
      .orderBy(asc(timetableEntries.startTime));
    const entries = rows.map((r) => ({
      ...this.map(r.e, r.e.classId, r.teacherName),
      className: r.className,
    }));
    return this.withCancellations(entries);
  }

  private map(
    e: typeof timetableEntries.$inferSelect,
    classId: string,
    teacherName: string | null,
  ): TimetableEntry {
    return {
      id: e.id,
      classId,
      subject: e.subject,
      teacherId: e.teacherId,
      teacherName: e.teacherId ? teacherName : null,
      dayOfWeek: e.dayOfWeek,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      room: e.room,
      cancellations: [],
    };
  }

  private async withCancellations<T extends TimetableEntry>(
    entries: T[],
  ): Promise<T[]> {
    if (!entries.length) return entries;
    const rows = await this.db
      .select()
      .from(timetableCancellations)
      .where(
        inArray(
          timetableCancellations.entryId,
          entries.map((e) => e.id),
        ),
      );
    return entries
      .map((e) => ({
        ...e,
        cancellations: rows
          .filter((r) => r.entryId === e.id)
          .map((r) => r.date)
          .sort(),
      }))
      .sort(timetableSort);
  }
}
