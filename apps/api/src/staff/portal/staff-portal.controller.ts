import { Body, Controller, Get, Ip, Param, Post } from '@nestjs/common';
import { staffChangeDecisionSchema } from '@sge/shared';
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
import { staffScope, type StaffScope } from '../staff-access.service.js';
import { StaffChangesService } from './staff-changes.service.js';
import { StaffNoticesService } from './staff-notices.service.js';
import { StaffPortalAccessService } from './staff-portal-access.service.js';

/** Côté école : ouvrir « Mon dossier » à une personne, et répondre aux modifications demandées. */
@Roles('etablissement')
@Allow('staff.write')
@Controller('school')
export class StaffPortalController {
  constructor(
    private readonly portal: StaffPortalAccessService,
    private readonly changes: StaffChangesService,
    private readonly notices: StaffNoticesService,
    private readonly policy: SchoolPolicy,
    private readonly audit: AuditService,
  ) {}

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: (scope: StaffScope) => Promise<T>,
  ): Promise<T> {
    await this.policy.assertWritable(schoolOf(user));
    return this.audit.traced(
      {
        action: `staff.${action}`,
        resourceType: 'staff',
        resourceId: id,
        user,
        ip,
      },
      () => fn(staffScope(user)),
    );
  }

  @Post('staff-portal/teachers')
  openTeachers(@CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.write(user, ip, 'portal.open-teachers', null, (scope) =>
      this.portal.openTeachers(user, scope),
    );
  }

  @Post('staff/:id/portal/open')
  open(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.write(user, ip, 'portal.open', id, (scope) =>
      this.portal.open(user, scope, id),
    );
  }

  @Post('staff/:id/portal/close')
  async close(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'portal.close', id, (scope) =>
      this.portal.close(user, scope, id),
    );
    return { ok: true };
  }

  @Post('staff/:id/portal/resend')
  async resend(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'portal.resend', id, (scope) =>
      this.portal.resend(scope, id),
    );
    return { ok: true };
  }

  @Get('staff-changes')
  pending(@CurrentUser() user: AuthUser) {
    return this.changes.pending(staffScope(user));
  }

  @Post('staff-changes/:id/decide')
  async decide(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: staffChangeDecisionSchema })
    body: z.infer<typeof staffChangeDecisionSchema>,
  ) {
    await this.write(user, ip, 'change.decide', id, (scope) =>
      this.changes.decide(user, scope, id, body),
    );
    await this.notices.changeDecided(id);
    return { ok: true };
  }
}
