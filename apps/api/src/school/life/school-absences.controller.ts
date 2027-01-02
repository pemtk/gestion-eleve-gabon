import {
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { and, desc, eq, gte, lte, ne } from 'drizzle-orm';
import {
  ATTENDANCE_STATUSES,
  JUSTIFICATIONS,
  type AttendanceStatus,
} from '@sge/shared';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import {
  attendanceRecords,
  classes,
  studentParents,
  students,
} from '../../db/schema.js';
import { dateLabel } from '../../learning/results.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { SchoolPolicy } from '../school.policy.js';
import { Allow } from '../access/school-access.js';

const absenceUpdate = z.object({
  status: z.enum(ATTENDANCE_STATUSES),
  justification: z.enum(JUSTIFICATIONS).nullable().optional(),
});

const periodSchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
const STATUS_TEXT: Record<AttendanceStatus, string> = {
  P: 'présent',
  A: 'absent',
  R: 'en retard',
};

/** Absences et retards : vue de l'appel des enseignants, justification (§7.6). */
@Roles('etablissement')
@Allow('studies')
@Controller('school')
export class SchoolAbsencesController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly notifications: NotificationsService,
  ) {}

  /** Absences et retards : vue de l'appel des enseignants (une seule source : `attendance_records`). */
  @Get('absences')
  async absences(
    @CurrentUser() user: AuthUser,
    @Query({ schema: periodSchema }) { from, to }: z.infer<typeof periodSchema>,
  ) {
    const rows = await this.db
      .select({
        r: attendanceRecords,
        firstName: students.firstName,
        lastName: students.lastName,
        className: classes.name,
      })
      .from(attendanceRecords)
      .innerJoin(students, eq(students.id, attendanceRecords.studentId))
      .innerJoin(classes, eq(classes.id, attendanceRecords.classId))
      .where(
        and(
          eq(attendanceRecords.schoolId, schoolOf(user)),
          ne(attendanceRecords.status, 'P'),
          from ? gte(attendanceRecords.date, from) : undefined,
          to ? lte(attendanceRecords.date, to) : undefined,
        ),
      )
      .orderBy(desc(attendanceRecords.date), attendanceRecords.id);
    return rows.map(({ r, firstName, lastName, className }) => ({
      id: String(r.id),
      studentId: r.studentId,
      student: `${firstName} ${lastName}`,
      className,
      date: r.date,
      dateLabel: dateLabel(r.date),
      lesson: r.lesson,
      status: r.status,
      justification: r.justification,
      parentReason: r.parentReason,
      parentNote: r.parentNote,
    }));
  }

  /** §7.7 — modifier un statut ou ajouter une justification : les parents sont prévenus de la correction. */
  @Patch('absences/:id')
  async updateAbsence(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: absenceUpdate }) body: z.infer<typeof absenceUpdate>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    if (!/^\d+$/.test(id)) throw new NotFoundException();
    const set: Partial<typeof attendanceRecords.$inferInsert> = {
      status: body.status,
    };
    if (body.justification !== undefined)
      set.justification = body.justification;
    const [before] = await this.db
      .select({ r: attendanceRecords, firstName: students.firstName })
      .from(attendanceRecords)
      .innerJoin(students, eq(students.id, attendanceRecords.studentId))
      .where(
        and(
          eq(attendanceRecords.id, Number(id)),
          eq(attendanceRecords.schoolId, sid),
        ),
      );
    if (!before) throw new NotFoundException();
    const [a] = await this.db
      .update(attendanceRecords)
      .set(set)
      .where(
        and(
          eq(attendanceRecords.id, Number(id)),
          eq(attendanceRecords.schoolId, sid),
        ),
      )
      .returning();
    if (!a) throw new NotFoundException();
    const changed =
      before.r.status !== a.status ||
      before.r.justification !== a.justification;
    return {
      id: String(a.id),
      status: a.status,
      justification: a.justification,
      parentsNotified: changed
        ? await this.tellParents(a, before.firstName)
        : 0,
    };
  }

  private async tellParents(
    record: typeof attendanceRecords.$inferSelect,
    firstName: string,
  ) {
    const parents = await this.db
      .select({ userId: studentParents.parentUserId })
      .from(studentParents)
      .where(eq(studentParents.studentId, record.studentId));
    const reached = await this.notifications.notify(
      parents.map((parent) => parent.userId),
      {
        kind: 'absence_corrected',
        params: {
          firstName,
          date: dateLabel(record.date),
          status: STATUS_TEXT[record.status as AttendanceStatus],
          label: record.justification ?? undefined,
        },
        target: `/absences?kid=${record.studentId}`,
        pref: 'a3',
        dedupe: `a3-corr:${record.id}:${record.status}:${record.justification ?? ''}`,
      },
    );
    return reached.length;
  }
}
