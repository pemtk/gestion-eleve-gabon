import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Ip,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  applicationDecisionSchema,
  applicationInputSchema,
  hireSchema,
  openingInputSchema,
  openingStateSchema,
  type ApplicationDecision,
  type ApplicationInput,
  type HireInput,
  type OpeningInput,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { Allow, hasPermission } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { staffScope } from '../staff/staff-access.service.js';
import { HiringService } from './hiring.service.js';
import { JobApplicationsService } from './job-applications.service.js';
import { JobOpeningsService } from './job-openings.service.js';
import { RecruitmentNoticesService } from './recruitment-notices.service.js';
import { RecruitmentQueryService } from './recruitment-query.service.js';

/** Recrutement de l'école : postes à pourvoir, candidatures, décisions et embauche. */
@Roles('etablissement')
@Allow('recruitment.manage')
@Controller('school')
export class RecruitmentController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly audit: AuditService,
    private readonly query: RecruitmentQueryService,
    private readonly openings: JobOpeningsService,
    private readonly applications: JobApplicationsService,
    private readonly hiring: HiringService,
    private readonly notices: RecruitmentNoticesService,
  ) {}

  @Get('recruitment')
  board(@CurrentUser() user: AuthUser) {
    return this.query.board(schoolOf(user));
  }

  @Post('job-openings')
  createOpening(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: openingInputSchema }) body: OpeningInput,
  ) {
    return this.write(user, ip, 'opening.create', null, (sid) =>
      this.openings.create(sid, body),
    );
  }

  @Put('job-openings/:id')
  updateOpening(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: openingInputSchema }) body: OpeningInput,
  ) {
    return this.write(user, ip, 'opening.update', id, (sid) =>
      this.openings.update(sid, id, body),
    );
  }

  @Put('job-openings/:id/state')
  closeOpening(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: openingStateSchema })
    { closed }: z.infer<typeof openingStateSchema>,
  ) {
    const action = closed ? 'opening.close' : 'opening.reopen';
    return this.write(user, ip, action, id, (sid) =>
      this.openings.setClosed(sid, id, closed),
    );
  }

  @Delete('job-openings/:id')
  removeOpening(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.write(user, ip, 'opening.remove', id, (sid) =>
      this.openings.remove(sid, id),
    );
  }

  @Get('job-applications/:id')
  application(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.query.detail(schoolOf(user), id);
  }

  @Post('job-applications')
  async apply(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: applicationInputSchema }) body: ApplicationInput,
  ) {
    const created = await this.write(
      user,
      ip,
      'application.create',
      null,
      (sid) => this.applications.create(sid, body),
    );
    await this.notices.received(created.id, user.sub);
    return created;
  }

  @Put('job-applications/:id')
  updateApplication(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: applicationInputSchema }) body: ApplicationInput,
  ) {
    return this.write(user, ip, 'application.update', id, (sid) =>
      this.applications.update(sid, id, body),
    );
  }

  @Post('job-applications/:id/decide')
  decide(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: applicationDecisionSchema }) body: ApplicationDecision,
  ) {
    return this.write(user, ip, 'application.decide', id, (sid) =>
      this.applications.decide(user, sid, id, body),
    );
  }

  @Post('job-applications/:id/hire')
  hire(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: hireSchema }) body: HireInput,
  ) {
    if (!hasPermission(user, 'staff.write'))
      throw new ForbiddenException(
        'L’embauche crée un dossier du personnel : votre accès ne le permet pas.',
      );
    return this.write(user, ip, 'application.hire', id, () =>
      this.hiring.hire(user, staffScope(user), id, body),
    );
  }

  @Delete('job-applications/:id')
  removeApplication(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.write(user, ip, 'application.remove', id, (sid) =>
      this.applications.remove(sid, id),
    );
  }

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: (schoolId: string) => Promise<T>,
  ): Promise<T> {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    return this.audit.traced(
      {
        action: `recruitment.${action}`,
        resourceType: 'recruitment',
        resourceId: id,
        user,
        ip,
      },
      () => fn(schoolId),
    );
  }
}
