import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Ip,
  NotFoundException,
  Param,
  Post,
  StreamableFile,
} from '@nestjs/common';
import {
  leaveInputSchema,
  monthSchema,
  PENDING_LEAVE,
  staffChangeSchema,
  type MyLeaves,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import { CurrentUser, Roles, type AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { getSetting } from '../../db/settings.js';
import { PayrollQueryService } from '../../payroll/payroll-query.service.js';
import { BrandingService } from '../../branding/branding.service.js';
import { payslipsPdf } from '../../payroll/pdf/payslips-pdf.js';
import { LicensedModule } from '../../licensing/license.guard.js';
import { AllowAnyAccess } from '../../school/access/school-access.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import type { StaffRecord } from '../staff-access.service.js';
import { parseParam } from '../time/params.js';
import { StaffLeaveQueryService } from '../time/staff-leave-query.service.js';
import { StaffLeaveService } from '../time/staff-leave.service.js';
import { MyFileService, ownScope } from './my-file.service.js';
import { StaffChangesService } from './staff-changes.service.js';
import { StaffNoticesService } from './staff-notices.service.js';

/** « Mon dossier » : chaque route ne porte que sur le dossier relié au compte connecté. */
@Roles('personnel', 'enseignant', 'etablissement')
@AllowAnyAccess()
@LicensedModule('personnel')
@Controller('me/staff')
export class MyFileController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly mine: MyFileService,
    private readonly payroll: PayrollQueryService,
    private readonly leaves: StaffLeaveService,
    private readonly leaveQuery: StaffLeaveQueryService,
    private readonly changes: StaffChangesService,
    private readonly notices: StaffNoticesService,
    private readonly policy: SchoolPolicy,
    private readonly audit: AuditService,
    private readonly branding: BrandingService,
  ) {}

  @Get()
  file(@CurrentUser() user: AuthUser) {
    return this.mine.file(user);
  }

  @Get('contracts')
  contracts(@CurrentUser() user: AuthUser) {
    return this.mine.signedContracts(user);
  }

  @Get('presence/:month')
  presence(@CurrentUser() user: AuthUser, @Param('month') month: string) {
    return this.mine.presence(user, parseParam(monthSchema, month));
  }

  @Get('leaves')
  async ownLeaves(@CurrentUser() user: AuthUser): Promise<MyLeaves> {
    const member = await this.mine.find(user);
    const [leaves, settings] = await Promise.all([
      this.leaveQuery.ofMember(ownScope(member), member.id),
      getSetting(this.db, member.schoolId, 'leave'),
    ]);
    return { ...leaves, settings };
  }

  @Post('leaves')
  async requestLeave(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: leaveInputSchema }) body: z.infer<typeof leaveInputSchema>,
  ) {
    const created = await this.write(user, ip, 'leave.request', (member) =>
      this.leaves.request(user, ownScope(member), member.id, body),
    );
    await this.notices.leaveRequested(created.id, user.sub);
    return created;
  }

  /** Retire sa propre demande tant que l'école n'a pas décidé. */
  @HttpCode(204)
  @Post('leaves/:id/cancel')
  async cancelLeave(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'leave.cancel', async (member) => {
      const { leaves } = await this.leaveQuery.ofMember(
        ownScope(member),
        member.id,
      );
      if (!leaves.some((leave) => leave.id === id))
        throw new NotFoundException('Congé introuvable.');
      await this.leaves.cancel(
        user,
        ownScope(member),
        id,
        'Retiré par la personne',
        PENDING_LEAVE,
      );
    });
  }

  @Post('changes')
  async requestChange(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: staffChangeSchema })
    body: z.infer<typeof staffChangeSchema>,
  ) {
    const created = await this.write(user, ip, 'change.request', (member) =>
      this.changes.request(member, body),
    );
    await this.notices.changeRequested(created.id, user.sub);
    return created;
  }

  @Get('pay')
  pay(@CurrentUser() user: AuthUser) {
    return this.mine.pay(user);
  }

  @Get('payslips/:id')
  payslip(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mine.payslip(user, id);
  }

  @Get('payslips/:id/pdf')
  async payslipPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ): Promise<StreamableFile> {
    const slip = await this.mine.payslip(user, id);
    const member = await this.mine.find(user);
    const { closedAt, slips } = await this.payroll.printable(member.schoolId, {
      slipId: slip.id,
    });
    const brand = await this.branding.forDocuments(member.schoolId);
    return new StreamableFile(await payslipsPdf(brand, closedAt, slips), {
      type: 'application/pdf',
    });
  }

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    fn: (member: StaffRecord) => Promise<T>,
  ): Promise<T> {
    const member = await this.mine.find(user);
    await this.policy.assertWritable(member.schoolId);
    return this.audit.traced(
      {
        action: `my-file.${action}`,
        resourceType: 'staff',
        resourceId: member.id,
        user,
        ip,
      },
      () => fn(member),
    );
  }
}
