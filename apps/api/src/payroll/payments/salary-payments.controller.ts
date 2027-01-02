import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Ip,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  cancelReasonSchema,
  groupPaymentSchema,
  monthSchema,
  paymentSettingsSchema,
  salaryPaymentSchema,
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
import { parseParam } from '../../staff/time/params.js';
import { StaffNoticesService } from '../../staff/portal/staff-notices.service.js';
import { SalaryPaymentsService } from './salary-payments.service.js';

/** Paiement des salaires d'une paie clôturée : un par un ou groupé, avec annulation motivée. Tout est tracé. */
@Roles('etablissement')
@Allow('payments.write')
@Controller('school')
export class SalaryPaymentsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly payments: SalaryPaymentsService,
    private readonly audit: AuditService,
    private readonly notices: StaffNoticesService,
  ) {}

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    details: Record<string, unknown>,
    fn: (schoolId: string) => Promise<T>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.audit.traced(
      {
        action: `payment.${action}`,
        resourceType: 'salary-payment',
        resourceId: id,
        user,
        ip,
        details,
      },
      () => fn(sid),
    );
  }

  @Allow('payroll.prepare')
  @Get('salary-payments')
  journal(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Query('month') raw = '',
  ) {
    const month = parseParam(monthSchema, raw);
    return this.audit.traced(
      {
        action: 'payment.list',
        resourceType: 'salary-payment',
        user,
        ip,
        details: { month },
      },
      () => this.payments.journal(schoolOf(user), month),
    );
  }

  @Post('payslips/:id/payments')
  async pay(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: salaryPaymentSchema })
    body: z.infer<typeof salaryPaymentSchema>,
  ) {
    const paid = await this.write(
      user,
      ip,
      'create',
      id,
      { payment: body },
      (s) => this.payments.pay(user, s, id, body),
    );
    await this.notices.paid(schoolOf(user), [id]);
    return paid;
  }

  @Post('payroll-periods/:id/payments')
  async payGroup(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: groupPaymentSchema })
    body: z.infer<typeof groupPaymentSchema>,
  ) {
    const paid = await this.write(
      user,
      ip,
      'group',
      id,
      { payment: body },
      (s) => this.payments.payGroup(user, s, id, body),
    );
    await this.notices.paid(schoolOf(user), body.slipIds);
    return paid;
  }

  @HttpCode(204)
  @Post('salary-payments/:id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: cancelReasonSchema })
    { reason }: z.infer<typeof cancelReasonSchema>,
  ) {
    return this.write(user, ip, 'cancel', id, { reason }, (s) =>
      this.payments.cancel(user, s, id, reason),
    );
  }

  @Allow('loans.manage', 'fees.collect')
  @Get('payment-settings')
  settings(@CurrentUser() user: AuthUser) {
    return getSetting(this.db, schoolOf(user), 'payments');
  }

  @Put('payment-settings')
  async saveSettings(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: paymentSettingsSchema })
    body: z.infer<typeof paymentSettingsSchema>,
  ) {
    await this.write(user, ip, 'settings', null, body, (s) =>
      setSetting(this.db, s, 'payments', body),
    );
    return body;
  }
}
