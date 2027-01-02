import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import {
  longDate,
  slotsCollide,
  timeRangeLabel,
  WEEKDAY_LABELS,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import {
  classes,
  teachers,
  timetableCancellations,
  timetableEntries,
} from '../db/schema.js';

type Candidate = Pick<
  typeof timetableEntries.$inferSelect,
  | 'classId'
  | 'teacherId'
  | 'dayOfWeek'
  | 'date'
  | 'startTime'
  | 'endTime'
  | 'room'
>;

const same = (a: string | null, b: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Conflits d'horaire : une classe, un enseignant ou une salle déjà pris au même moment dans l'école. */
@Injectable()
export class TimetableConflictsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Refuse le créneau (409) en disant ce qui le gêne ; l'école peut le garder quand même (classes regroupées, demi-groupes). */
  async assertFree(schoolId: string, slot: Candidate, ignoredId?: string) {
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
          or(
            eq(timetableEntries.classId, slot.classId),
            slot.teacherId
              ? eq(timetableEntries.teacherId, slot.teacherId)
              : undefined,
            slot.room
              ? eq(
                  sql`lower(trim(${timetableEntries.room}))`,
                  slot.room.trim().toLowerCase(),
                )
              : undefined,
          ),
        ),
      );
    const others = rows.filter((row) => row.e.id !== ignoredId);
    if (!others.length) return;
    const cancelled = await this.db
      .select()
      .from(timetableCancellations)
      .where(
        inArray(
          timetableCancellations.entryId,
          others.map((row) => row.e.id),
        ),
      );
    const cancellationsOf = (id?: string) =>
      cancelled.filter((row) => row.entryId === id).map((row) => row.date);
    const own = ignoredId
      ? (
          await this.db
            .select()
            .from(timetableCancellations)
            .where(eq(timetableCancellations.entryId, ignoredId))
        ).map((row) => row.date)
      : [];
    const messages = others
      .filter((row) =>
        slotsCollide(
          { ...slot, cancellations: own },
          { ...row.e, cancellations: cancellationsOf(row.e.id) },
        ),
      )
      .map(({ e, className, teacherName }) => {
        const when = `${e.date ? `le ${longDate(new Date(`${e.date}T12:00:00`))}` : `le ${WEEKDAY_LABELS[e.dayOfWeek!]!.toLowerCase()}`}, ${timeRangeLabel(e)}`;
        if (slot.teacherId && e.teacherId === slot.teacherId)
          return `${teacherName} a déjà cours en ${className} (${when}).`;
        if (e.classId === slot.classId)
          return `La classe a déjà cours de ${e.subject} (${when}).`;
        return same(e.room, slot.room)
          ? `La salle ${e.room} est déjà prise par la ${className} (${when}).`
          : null;
      })
      .filter((message) => message !== null);
    if (messages.length)
      throw new ConflictException({
        code: 'TIMETABLE_CONFLICT',
        message: [...new Set(messages)].join(' '),
      });
  }
}
