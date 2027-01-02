import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  timetableCancelSchema,
  timetableEntrySchema,
  timetableEntryUpdateSchema,
} from '@sge/shared';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  classes,
  teachers,
  timetableCancellations,
  timetableEntries,
} from '../db/schema.js';
import { SchoolPolicy } from './school.policy.js';
import { TimetableConflictsService } from './timetable-conflicts.service.js';
import { TimetableService } from './timetable.service.js';
import { Allow } from './access/school-access.js';

/** Emplois du temps des classes, saisis par l'administration de l'établissement (grille hebdomadaire et exceptions datées). */
@Roles('etablissement')
@Allow('studies')
@Controller('school')
export class SchoolTimetableController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly timetable: TimetableService,
    private readonly conflicts: TimetableConflictsService,
  ) {}

  /** Grille complète d'une classe : créneaux récurrents, créneaux datés et annulations. */
  @Get('classes/:classId/timetable')
  async grid(@CurrentUser() user: AuthUser, @Param('classId') classId: string) {
    await this.assertClass(schoolOf(user), classId);
    return this.timetable.entriesForClass(schoolOf(user), classId);
  }

  @Post('classes/:classId/timetable')
  async create(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Body({ schema: timetableEntrySchema })
    body: z.infer<typeof timetableEntrySchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.assertClass(sid, classId);
    await this.assertTeacher(sid, body.teacherId);
    const entry = {
      classId,
      subject: body.subject,
      teacherId: body.teacherId ?? null,
      dayOfWeek: body.dayOfWeek ?? null,
      date: body.date || null,
      startTime: body.startTime,
      endTime: body.endTime,
      room: body.room || null,
    };
    if (!body.force) await this.conflicts.assertFree(sid, entry);
    await this.db
      .insert(timetableEntries)
      .values({ id: randomUUID(), schoolId: sid, ...entry });
    return this.timetable.entriesForClass(sid, classId);
  }

  @Patch('timetable/:entryId')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('entryId') entryId: string,
    @Body({ schema: timetableEntryUpdateSchema })
    body: z.infer<typeof timetableEntryUpdateSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const entry = await this.entryOf(sid, entryId);
    await this.assertTeacher(sid, body.teacherId);
    const next = {
      subject: body.subject ?? entry.subject,
      teacherId:
        body.teacherId === undefined
          ? entry.teacherId
          : (body.teacherId ?? null),
      dayOfWeek:
        body.dayOfWeek === undefined
          ? entry.dayOfWeek
          : (body.dayOfWeek ?? null),
      date: body.date === undefined ? entry.date : body.date || null,
      startTime: body.startTime ?? entry.startTime,
      endTime: body.endTime ?? entry.endTime,
      room: body.room === undefined ? entry.room : body.room || null,
    };
    if ((next.dayOfWeek == null) === (next.date == null))
      throw new BadRequestException(
        'Le créneau doit être hebdomadaire ou daté, pas les deux.',
      );
    if (next.endTime <= next.startTime)
      throw new BadRequestException('La fin doit être après le début.');
    if (!body.force)
      await this.conflicts.assertFree(
        sid,
        { ...next, classId: entry.classId },
        entryId,
      );
    await this.db
      .update(timetableEntries)
      .set(next)
      .where(
        and(
          eq(timetableEntries.id, entryId),
          eq(timetableEntries.schoolId, sid),
        ),
      );
    return this.timetable.entriesForClass(sid, entry.classId);
  }

  @Delete('timetable/:entryId')
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('entryId') entryId: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const entry = await this.entryOf(sid, entryId);
    await this.db
      .delete(timetableEntries)
      .where(
        and(
          eq(timetableEntries.id, entryId),
          eq(timetableEntries.schoolId, sid),
        ),
      );
    return this.timetable.entriesForClass(sid, entry.classId);
  }

  /** Annule une occurrence d'un créneau récurrent pour une date (jour férié, absence annoncée…). */
  @Post('timetable/:entryId/cancellations')
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('entryId') entryId: string,
    @Body({ schema: timetableCancelSchema })
    body: z.infer<typeof timetableCancelSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const entry = await this.entryOf(sid, entryId);
    await this.db
      .insert(timetableCancellations)
      .values({ entryId, date: body.date })
      .onConflictDoNothing();
    return this.timetable.entriesForClass(sid, entry.classId);
  }

  @Delete('timetable/:entryId/cancellations/:date')
  async uncancel(
    @CurrentUser() user: AuthUser,
    @Param('entryId') entryId: string,
    @Param('date') date: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const entry = await this.entryOf(sid, entryId);
    await this.db
      .delete(timetableCancellations)
      .where(
        and(
          eq(timetableCancellations.entryId, entryId),
          eq(timetableCancellations.date, date),
        ),
      );
    return this.timetable.entriesForClass(sid, entry.classId);
  }

  /** Classe de l'école ou 404 (jamais celle d'une autre école). */
  private async assertClass(schoolId: string, classId: string) {
    const [c] = await this.db
      .select({ id: classes.id })
      .from(classes)
      .where(and(eq(classes.id, classId), eq(classes.schoolId, schoolId)));
    if (!c) throw new NotFoundException();
  }

  /** Enseignant de l'école, si renseigné. */
  private async assertTeacher(schoolId: string, teacherId?: string | null) {
    if (!teacherId) return;
    const [t] = await this.db
      .select({ id: teachers.id })
      .from(teachers)
      .where(and(eq(teachers.id, teacherId), eq(teachers.schoolId, schoolId)));
    if (!t) throw new NotFoundException();
  }

  /** Créneau de l'école ou 404. */
  private async entryOf(schoolId: string, entryId: string) {
    const [e] = await this.db
      .select()
      .from(timetableEntries)
      .where(
        and(
          eq(timetableEntries.id, entryId),
          eq(timetableEntries.schoolId, schoolId),
        ),
      );
    if (!e) throw new NotFoundException();
    return e;
  }
}
