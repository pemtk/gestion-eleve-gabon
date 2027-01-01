import { Body, Controller, Get, Ip, Param, Put } from '@nestjs/common';
import { monthSchema, staffAttendanceSchema } from '@sge/shared';
import { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { Allow } from '../../school/access/school-access.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { staffScope } from '../staff-access.service.js';
import { parseParam } from './params.js';
import { StaffNoticesService } from '../portal/staff-notices.service.js';
import { StaffAttendanceService } from './staff-attendance.service.js';

/** Pointage du personnel par la direction, les ressources humaines ou un responsable de campus. */
@Roles('etablissement')
@Allow('attendance.write')
@Controller('school')
export class StaffAttendanceController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly attendance: StaffAttendanceService,
    private readonly audit: AuditService,
    private readonly notices: StaffNoticesService,
  ) {}

  @Get('staff-attendance/day/:date')
  day(@CurrentUser() user: AuthUser, @Param('date') date: string) {
    return this.attendance.sheet(
      staffScope(user),
      parseParam(z.iso.date('Date invalide.'), date),
    );
  }

  @Get('staff-attendance/month/:month')
  month(@CurrentUser() user: AuthUser, @Param('month') month: string) {
    return this.attendance.month(
      staffScope(user),
      parseParam(monthSchema, month),
    );
  }

  @Put('staff-attendance')
  async save(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: staffAttendanceSchema })
    body: z.infer<typeof staffAttendanceSchema>,
  ) {
    await this.policy.assertWritable(schoolOf(user));
    await this.audit.traced(
      {
        action: 'staff.attendance.save',
        resourceType: 'staff-attendance',
        resourceId: body.date,
        user,
        ip,
      },
      () => this.attendance.save(user, staffScope(user), body.date, body.marks),
    );
    await this.notices.absences(
      schoolOf(user),
      body.date,
      body.marks
        .filter((mark) => mark.status === 'Absent' && !mark.justified)
        .map((mark) => mark.staffId),
    );
    return { ok: true };
  }
}
