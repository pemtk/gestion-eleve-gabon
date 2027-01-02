import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { attendanceSchema, initials, todayIso } from '@sge/shared';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { attendanceRecords, studentParents } from '../../db/schema.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { dateLabel } from '../results.js';
import { assertTeaches } from '../context.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { RollLessonsService } from './roll-lessons.service.js';
import { TeacherRosterService } from './teacher-roster.service.js';

/** Appel de la classe (§6.5) : lecture et enregistrement. */
@Roles('enseignant')
@Controller('me/teacher')
export class TeacherAttendanceController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly roster: TeacherRosterService,
    private readonly notifications: NotificationsService,
    private readonly rollLessons: RollLessonsService,
    private readonly policy: SchoolPolicy,
  ) {}

  /** Cours de l'enseignant dans cette classe ce jour-là ; sans cours planifié, un appel par matière. */
  @Get('attendance/lessons')
  async lessons(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId: string,
    @Query('date') date = todayIso(),
  ) {
    if (!classId) throw new BadRequestException('Choisissez une classe.');
    return this.rollLessons.of(user, classId, date);
  }

  /** Appel d'un cours : un élève sans ligne est « présent » par défaut. */
  @Get('attendance')
  async roll(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId: string,
    @Query('date') date = todayIso(),
    @Query('lesson') lesson = '',
  ) {
    if (!classId) throw new BadRequestException('Choisissez une classe.');
    const sid = schoolOf(user);
    await assertTeaches(this.db, user, classId);
    const saved = await this.db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.schoolId, sid),
          eq(attendanceRecords.classId, classId),
          eq(attendanceRecords.date, date),
          eq(attendanceRecords.lesson, lesson),
        ),
      );
    return (await this.roster.roster(sid, classId)).map((s) => {
      const r = saved.find((x) => x.studentId === s.id);
      return {
        studentId: s.id,
        name: `${s.firstName} ${s.lastName}`,
        initials: initials(`${s.firstName} ${s.lastName}`),
        status: r?.status ?? 'P',
        justification: r?.justification ?? null,
      };
    });
  }

  /** §6.5 — enregistre l'appel (rejouable : une ligne par classe, jour, cours et élève). Les parents des absents/retardataires sont à prévenir. */
  @Post('attendance')
  async saveAttendance(
    @CurrentUser() user: AuthUser,
    @Body({ schema: attendanceSchema }) body: z.infer<typeof attendanceSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    if (body.date > todayIso())
      throw new BadRequestException(
        'L’appel d’un jour à venir ne peut pas être enregistré.',
      );
    const lesson = (
      await this.rollLessons.of(user, body.classId, body.date)
    ).find((l) => l.lesson === body.lesson);
    const roster = await this.roster.roster(sid, body.classId);
    const ids = new Set(roster.map((s) => s.id));
    if (body.entries.some((e) => !ids.has(e.studentId)))
      throw new BadRequestException(
        'Un élève de l’appel n’appartient pas à cette classe.',
      );
    if (body.entries.length) {
      await this.db
        .insert(attendanceRecords)
        .values(
          body.entries.map((e) => ({
            schoolId: sid,
            classId: body.classId,
            studentId: e.studentId,
            date: body.date,
            lesson: body.lesson,
            subject: lesson?.subject ?? null,
            status: e.status,
            justification: e.status === 'P' ? null : (e.justification ?? null),
            takenBy: user.sub,
          })),
        )
        .onConflictDoUpdate({
          target: [
            attendanceRecords.classId,
            attendanceRecords.date,
            attendanceRecords.lesson,
            attendanceRecords.studentId,
          ],
          set: {
            status: sql`excluded.status`,
            justification: sql`excluded.justification`,
            takenBy: sql`excluded.taken_by`,
          },
        });
    }
    // §5.4 — absence ou retard : les parents rattachés sont prévenus (une fois par jour et élève).
    const notified = new Set<string>();
    for (const e of body.entries.filter((x) => x.status !== 'P')) {
      const s = roster.find((r) => r.id === e.studentId);
      if (!s) continue;
      const parents = (
        await this.db
          .select({ parentUserId: studentParents.parentUserId })
          .from(studentParents)
          .where(eq(studentParents.studentId, e.studentId))
      ).map((r) => r.parentUserId);
      const reached = await this.notifications.notify(parents, {
        kind: e.status === 'R' ? 'late' : 'absence',
        params: { firstName: s.firstName, date: dateLabel(body.date) },
        target: `/absences?kid=${e.studentId}`,
        pref: 'a3',
        dedupe: `a3:${e.studentId}:${body.date}`,
      });
      reached.forEach((id) => notified.add(id));
    }
    return {
      saved: body.entries.length,
      /** Parents réellement prévenus : ceux qui ont un compte et n'ont pas coupé cette alerte. */
      parentsNotified: notified.size,
    };
  }
}
