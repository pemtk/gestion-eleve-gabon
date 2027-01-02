import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Put,
  Query,
} from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { subjectRemarksSchema } from '@sge/shared';
import { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { subjectRemarks } from '../db/schema.js';
import { assertTeaches } from '../learning/context.js';
import { TeacherRosterService } from '../learning/teacher/teacher-roster.service.js';
import { currentPeriod } from '../school/school-years.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { loadGradeBook } from './grade-book.js';

/** Appréciations du trimestre, écrites par l'enseignant de la matière et reprises sur le bulletin. */
@Roles('enseignant')
@Controller('me/teacher/remarks')
export class TeacherRemarksController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly roster: TeacherRosterService,
    private readonly policy: SchoolPolicy,
  ) {}

  /** Élèves de la classe, avec leur moyenne dans la matière et l'appréciation déjà écrite. */
  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId: string,
    @Query('subject') subject: string,
    @Query('trimester') asked?: string,
  ) {
    const sid = schoolOf(user);
    await assertTeaches(this.db, user, classId, subject);
    const current = await currentPeriod(this.db, sid);
    const trimester = asked || current.trimester;
    const pupils = await this.roster.roster(sid, classId);
    const ids = pupils.map((pupil) => pupil.id);
    const book = await loadGradeBook(this.db, sid, current.year, ids);
    const written = ids.length
      ? await this.db
          .select()
          .from(subjectRemarks)
          .where(
            and(
              eq(subjectRemarks.year, current.year),
              eq(subjectRemarks.trimester, trimester),
              eq(subjectRemarks.subject, subject),
              inArray(subjectRemarks.studentId, ids),
            ),
          )
      : [];
    return {
      trimester,
      students: pupils.map((pupil) => ({
        id: pupil.id,
        name: `${pupil.firstName} ${pupil.lastName}`,
        average:
          book
            .get(pupil.id)
            ?.get(trimester)
            ?.subjects.find((line) => line.subject === subject)?.average ??
          null,
        text: written.find((row) => row.studentId === pupil.id)?.text ?? '',
      })),
    };
  }

  @Put()
  async save(
    @CurrentUser() user: AuthUser,
    @Body({ schema: subjectRemarksSchema })
    body: z.infer<typeof subjectRemarksSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const { classId, subject, trimester } = body;
    const { teacherId } = await assertTeaches(this.db, user, classId, subject);
    const { year } = await currentPeriod(this.db, sid);
    const pupils = new Set(
      (await this.roster.roster(sid, classId)).map((pupil) => pupil.id),
    );
    const remarks = [
      ...new Map(body.remarks.map((row) => [row.studentId, row.text])),
    ];
    if (remarks.some(([studentId]) => !pupils.has(studentId)))
      throw new BadRequestException(
        'Une appréciation concerne un élève qui n’est pas dans cette classe.',
      );
    if (remarks.length)
      await this.db
        .insert(subjectRemarks)
        .values(
          remarks.map(([studentId, text]) => ({
            schoolId: sid,
            studentId,
            year,
            trimester,
            subject,
            text,
            teacherId,
          })),
        )
        .onConflictDoUpdate({
          target: [
            subjectRemarks.studentId,
            subjectRemarks.year,
            subjectRemarks.trimester,
            subjectRemarks.subject,
          ],
          set: {
            text: sql`excluded.text`,
            teacherId: sql`excluded.teacher_id`,
          },
        });
    return { saved: remarks.length };
  }
}
