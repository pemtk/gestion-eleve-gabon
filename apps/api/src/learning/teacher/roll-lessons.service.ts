import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { timeRangeLabel, type RollLesson } from '@sge/shared';
import { schoolOf, type AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { attendanceRecords } from '../../db/schema.js';
import { TimetableService } from '../../school/timetable.service.js';
import { assertTeaches } from '../context.js';

/** Jour de la semaine d'une date ISO (1 = lundi … 7 = dimanche). */
const weekday = (date: string) =>
  new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

/** Cours où un enseignant fait l'appel, d'après l'emploi du temps de la classe. */
@Injectable()
export class RollLessonsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly timetable: TimetableService,
  ) {}

  async of(
    user: AuthUser,
    classId: string,
    date: string,
  ): Promise<RollLesson[]> {
    const schoolId = schoolOf(user);
    const mine = await assertTeaches(this.db, user, classId);
    const planned = (await this.timetable.entriesForClass(schoolId, classId))
      .filter(
        (entry) =>
          entry.teacherId === mine.teacherId &&
          (entry.date
            ? entry.date === date
            : entry.dayOfWeek === weekday(date)) &&
          !entry.cancellations.includes(date),
      )
      .map((entry) => ({
        lesson: timeRangeLabel(entry),
        subject: entry.subject,
      }));
    const taken = await this.db
      .selectDistinct({ lesson: attendanceRecords.lesson })
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.schoolId, schoolId),
          eq(attendanceRecords.classId, classId),
          eq(attendanceRecords.date, date),
        ),
      );
    // Sans cours planifié, l'appel porte le nom de la matière : deux enseignants ne s'écrasent pas.
    const lessons = planned.length
      ? planned
      : [{ lesson: mine.subject, subject: mine.subject }];
    return lessons.map((lesson) => ({
      ...lesson,
      done: taken.some((row) => row.lesson === lesson.lesson),
    }));
  }
}
