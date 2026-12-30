import { Body, Controller, Get, Ip, Param, Post, Put } from '@nestjs/common';
import {
  monthSchema,
  reopenHoursSchema,
  teacherMonthSchema,
  teachingSessionSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { Allow } from '../../school/access/school-access.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { parseParam } from './params.js';
import { TeachingHoursService } from './teaching-hours.service.js';

/** Suivi des cours donnés et validation des heures par le responsable pédagogique, avant la paie. */
@Roles('etablissement')
@Allow('hours.validate')
@Controller('school')
export class TeachingHoursController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly hours: TeachingHoursService,
    private readonly audit: AuditService,
  ) {}

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string,
    fn: (schoolId: string) => Promise<T>,
    reason?: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.audit.traced(
      {
        action: `staff.hours.${action}`,
        resourceType: 'teaching-hours',
        resourceId: id,
        user,
        ip,
        ...(reason ? { details: { reason } } : {}),
      },
      () => fn(sid),
    );
  }

  @Get('teaching-hours/:month')
  month(@CurrentUser() user: AuthUser, @Param('month') month: string) {
    return this.hours.month(schoolOf(user), parseParam(monthSchema, month));
  }

  @Put('teaching-sessions')
  async record(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: teachingSessionSchema })
    body: z.infer<typeof teachingSessionSchema>,
  ) {
    await this.write(user, ip, 'record', `${body.entryId}:${body.date}`, (s) =>
      this.hours.record(user, s, body),
    );
    return { ok: true };
  }

  @Post('teaching-hours/record-all')
  recordAll(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: teacherMonthSchema })
    { teacherId, month }: z.infer<typeof teacherMonthSchema>,
  ) {
    return this.write(user, ip, 'record-all', `${teacherId}:${month}`, (s) =>
      this.hours.recordAll(user, s, teacherId, month),
    );
  }

  @Post('teaching-hours/validate')
  validate(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: teacherMonthSchema })
    { teacherId, month }: z.infer<typeof teacherMonthSchema>,
  ) {
    return this.write(user, ip, 'validate', `${teacherId}:${month}`, (s) =>
      this.hours.validate(user, s, teacherId, month),
    );
  }

  @Post('teaching-hours/reopen')
  async reopen(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: reopenHoursSchema })
    { teacherId, month, reason }: z.infer<typeof reopenHoursSchema>,
  ) {
    await this.write(
      user,
      ip,
      'reopen',
      `${teacherId}:${month}`,
      (s) => this.hours.reopen(s, teacherId, month),
      reason,
    );
    return { ok: true };
  }
}
