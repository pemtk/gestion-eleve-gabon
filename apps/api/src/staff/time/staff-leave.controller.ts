import {
  Body,
  Controller,
  Get,
  Inject,
  Ip,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  leaveCreditSchema,
  leaveDecisionSchema,
  leaveInputSchema,
  leaveRefusalSchema,
  leaveSettingsSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { getSetting, setSetting } from '../../db/settings.js';
import { Allow } from '../../school/access/school-access.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { staffScope, type StaffScope } from '../staff-access.service.js';
import { StaffNoticesService } from '../portal/staff-notices.service.js';
import { StaffLeaveQueryService } from './staff-leave-query.service.js';
import { StaffLeaveService } from './staff-leave.service.js';

/** Congés et permissions du personnel : demandes, décisions, soldes et règles de l'école. */
@Roles('etablissement')
@Allow('leave.approve')
@Controller('school')
export class StaffLeaveController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly query: StaffLeaveQueryService,
    private readonly leaves: StaffLeaveService,
    private readonly audit: AuditService,
    private readonly notices: StaffNoticesService,
  ) {}

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: (scope: StaffScope) => Promise<T>,
  ) {
    await this.policy.assertWritable(schoolOf(user));
    return this.audit.traced(
      {
        action: `staff.leave.${action}`,
        resourceType: 'staff-leave',
        resourceId: id,
        user,
        ip,
      },
      () => fn(staffScope(user)),
    );
  }

  @Allow('leave.request')
  @Get('staff-leaves')
  list(@CurrentUser() user: AuthUser) {
    return this.query.ofSchool(staffScope(user));
  }

  @Allow('leave.request')
  @Get('staff/:id/leaves')
  ofMember(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.query.ofMember(staffScope(user), id);
  }

  @Allow('leave.request')
  @Get('leave-settings')
  settings(@CurrentUser() user: AuthUser) {
    return getSetting(this.db, schoolOf(user), 'leave');
  }

  @Allow('staff.settings')
  @Put('leave-settings')
  async saveSettings(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: leaveSettingsSchema })
    body: z.infer<typeof leaveSettingsSchema>,
  ) {
    await this.write(user, ip, 'settings', null, ({ schoolId }) =>
      setSetting(this.db, schoolId, 'leave', body),
    );
    return body;
  }

  @Allow('leave.request')
  @Post('staff/:id/leaves')
  async request(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: leaveInputSchema }) body: z.infer<typeof leaveInputSchema>,
  ) {
    const created = await this.write(user, ip, 'request', id, (scope) =>
      this.leaves.request(user, scope, id, body),
    );
    await this.notices.leaveRequested(created.id, user.sub);
    return created;
  }

  @Allow('leave.request')
  @Post('staff-leaves/:id/review')
  async review(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'review', id, (scope) =>
      this.leaves.review(user, scope, id),
    );
    return { ok: true };
  }

  @Post('staff-leaves/:id/approve')
  async approve(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: leaveDecisionSchema })
    body: z.infer<typeof leaveDecisionSchema>,
  ) {
    await this.write(user, ip, 'approve', id, (scope) =>
      this.leaves.approve(user, scope, id, body.note),
    );
    await this.notices.leaveChanged(id);
    return { ok: true };
  }

  @Post('staff-leaves/:id/refuse')
  async refuse(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: leaveRefusalSchema })
    body: z.infer<typeof leaveRefusalSchema>,
  ) {
    await this.write(user, ip, 'refuse', id, (scope) =>
      this.leaves.refuse(user, scope, id, body.note),
    );
    await this.notices.leaveChanged(id);
    return { ok: true };
  }

  @Post('staff-leaves/:id/cancel')
  async cancel(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: leaveRefusalSchema })
    body: z.infer<typeof leaveRefusalSchema>,
  ) {
    await this.write(user, ip, 'cancel', id, (scope) =>
      this.leaves.cancel(user, scope, id, body.note),
    );
    await this.notices.leaveChanged(id);
    return { ok: true };
  }

  @Post('leave-credits')
  credit(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: leaveCreditSchema })
    body: z.infer<typeof leaveCreditSchema>,
  ) {
    return this.write(user, ip, 'credit', body.staffId, (scope) =>
      this.leaves.credit(user, scope, body),
    );
  }
}
