import { Body, Controller, Get, Ip, Put } from '@nestjs/common';
import { holidaysSchema, type HolidaysInput } from '@sge/shared';
import { AuditService } from '../../audit/audit.service.js';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { Allow, AllowAnyAccess } from '../../school/access/school-access.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { HolidaysService } from './holidays.service.js';

/** Jours fériés de l'école : visibles de tous ses accès, modifiés avec les réglages du personnel. */
@Roles('etablissement')
@Controller('school/holidays')
export class HolidaysController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly holidays: HolidaysService,
    private readonly audit: AuditService,
  ) {}

  @AllowAnyAccess()
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.holidays.list(schoolOf(user));
  }

  @Allow('staff.settings')
  @Put()
  async save(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: holidaysSchema }) body: HolidaysInput,
  ) {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    return this.audit.traced(
      {
        action: 'staff.leave.holidays',
        resourceType: 'staff-leave',
        resourceId: null,
        user,
        ip,
      },
      () => this.holidays.save(user, schoolId, body.holidays),
    );
  }
}
