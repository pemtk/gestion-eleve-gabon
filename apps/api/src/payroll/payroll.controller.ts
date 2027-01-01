import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  Post,
  StreamableFile,
} from '@nestjs/common';
import {
  payAdjustmentSchema,
  payrollPeriodSchema,
  payrollReopenSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { StaffNoticesService } from '../staff/portal/staff-notices.service.js';
import { PayrollQueryService } from './payroll-query.service.js';
import { PayrollService } from './payroll.service.js';
import { BrandingService } from '../branding/branding.service.js';
import { payslipsPdf } from './pdf/payslips-pdf.js';

/** Paie mensuelle et bulletins. Chaque lecture et chaque étape sont inscrites au journal d'audit. */
@Roles('etablissement')
@Allow('payroll.prepare')
@Controller('school')
export class PayrollController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly query: PayrollQueryService,
    private readonly payroll: PayrollService,
    private readonly audit: AuditService,
    private readonly notices: StaffNoticesService,
    private readonly branding: BrandingService,
  ) {}

  private read<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: (schoolId: string) => Promise<T>,
    details?: Record<string, unknown>,
  ) {
    return this.audit.traced(
      {
        action: `payroll.${action}`,
        resourceType: 'payroll',
        resourceId: id,
        user,
        ip,
        details,
      },
      () => fn(schoolOf(user)),
    );
  }

  private async write<T>(...args: Parameters<typeof this.read<T>>) {
    await this.policy.assertWritable(schoolOf(args[0]));
    return this.read(...args);
  }

  @Get('payroll-periods')
  periods(@CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.read(user, ip, 'list', null, (s) => this.query.periods(s));
  }

  @Get('payroll-periods/:id')
  period(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.read(user, ip, 'read', id, (s) => this.query.period(s, id));
  }

  @Post('payroll-periods')
  async create(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: payrollPeriodSchema })
    { month }: z.infer<typeof payrollPeriodSchema>,
  ) {
    const created = await this.write(
      user,
      ip,
      'create',
      null,
      (s) => this.payroll.create(user, s, month),
      { month },
    );
    await this.notices.payrollReady(schoolOf(user), created.id, user.sub);
    return created;
  }

  @Post('payroll-periods/:id/calculate')
  async calculate(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'calculate', id, (s) =>
      this.payroll.calculate(s, id),
    );
    return { ok: true };
  }

  @Allow('payroll.validate')
  @Post('payroll-periods/:id/validate')
  async validate(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'validate', id, (s) =>
      this.payroll.validate(user, s, id),
    );
    return { ok: true };
  }

  @Allow('payroll.validate')
  @Post('payroll-periods/:id/unvalidate')
  async unvalidate(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'unvalidate', id, (s) =>
      this.payroll.unvalidate(s, id),
    );
    return { ok: true };
  }

  @Allow('payroll.validate')
  @Post('payroll-periods/:id/close')
  async close(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'close', id, (s) =>
      this.payroll.close(user, s, id),
    );
    await this.notices.payslipsReady(schoolOf(user), id);
    return { ok: true };
  }

  @Allow('payroll.validate')
  @Post('payroll-periods/:id/reopen')
  async reopen(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: payrollReopenSchema })
    { reason }: z.infer<typeof payrollReopenSchema>,
  ) {
    await this.write(
      user,
      ip,
      'reopen',
      id,
      (s) => this.payroll.reopen(user, s, id, reason),
      { reason },
    );
    return { ok: true };
  }

  @Get('payroll-periods/:id/pdf')
  periodPdf(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.read(user, ip, 'print', id, (s) =>
      this.pdf(s, { periodId: id }),
    );
  }

  @Get('payslips/:id')
  payslip(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.read(user, ip, 'payslip.read', id, (s) =>
      this.query.payslip(s, id),
    );
  }

  @Get('payslips/:id/pdf')
  payslipPdf(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.read(user, ip, 'payslip.print', id, (s) =>
      this.pdf(s, { slipId: id }),
    );
  }

  @Post('payslips/:id/adjustments')
  addAdjustment(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: payAdjustmentSchema })
    body: z.infer<typeof payAdjustmentSchema>,
  ) {
    return this.write(
      user,
      ip,
      'adjustment.add',
      id,
      (s) => this.payroll.addAdjustment(user, s, id, body),
      { adjustment: body },
    );
  }

  @Delete('pay-adjustments/:id')
  async removeAdjustment(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'adjustment.remove', id, (s) =>
      this.payroll.removeAdjustment(s, id),
    );
    return { ok: true };
  }

  private async pdf(
    schoolId: string,
    target: { slipId: string } | { periodId: string },
  ): Promise<StreamableFile> {
    const { closedAt, slips } = await this.query.printable(schoolId, target);
    const brand = await this.branding.forDocuments(schoolId);
    return new StreamableFile(await payslipsPdf(brand, closedAt, slips), {
      type: 'application/pdf',
    });
  }
}
