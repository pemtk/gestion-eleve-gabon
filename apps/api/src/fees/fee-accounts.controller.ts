import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { between } from 'drizzle-orm';
import {
  cancelReasonSchema,
  feeDiscountSchema,
  feePaymentSchema,
  feeReminderSchema,
  monthBounds,
  monthSchema,
  type FeeDiscountInput,
  type FeePaymentInput,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { feePayments } from '../db/schema.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { parseParam } from '../staff/time/params.js';
import { FeeAccountsService } from './fee-accounts.service.js';
import { FeePaymentsService } from './fee-payments.service.js';
import { FeeReceiptsService } from './fee-receipts.service.js';

/** Comptes de scolarité des élèves : soldes, encaissements, reçus et relances. Une réduction ou une annulation demande le droit de gestion. */
@Roles('etablissement')
@Allow('fees.collect')
@Controller('school')
export class FeeAccountsController {
  constructor(
    private readonly accounts: FeeAccountsService,
    private readonly payments: FeePaymentsService,
    private readonly receipts: FeeReceiptsService,
    private readonly policy: SchoolPolicy,
    private readonly audit: AuditService,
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
        action: `fee-account.${action}`,
        resourceType: 'fee-account',
        resourceId: id,
        user,
        ip,
        details,
      },
      () => fn(sid),
    );
  }

  @Get('fee-accounts')
  list(@CurrentUser() user: AuthUser) {
    return this.accounts.list(schoolOf(user));
  }

  @Get('fee-accounts/:studentId')
  statement(
    @CurrentUser() user: AuthUser,
    @Param('studentId') studentId: string,
  ) {
    return this.accounts.statement(schoolOf(user), studentId);
  }

  @Post('fee-accounts/:studentId/payments')
  pay(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('studentId') studentId: string,
    @Body({ schema: feePaymentSchema }) body: FeePaymentInput,
  ) {
    return this.write(user, ip, 'pay', studentId, { payment: body }, (sid) =>
      this.payments.pay(user, sid, studentId, body),
    );
  }

  @Allow('fees.manage')
  @HttpCode(204)
  @Put('fee-accounts/:studentId/discount')
  discount(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('studentId') studentId: string,
    @Body({ schema: feeDiscountSchema }) body: FeeDiscountInput,
  ) {
    return this.write(
      user,
      ip,
      'discount',
      studentId,
      { discount: body },
      (sid) => this.payments.discount(sid, studentId, body),
    );
  }

  /** Encaissements d'un mois civil, pour la caisse. */
  @Get('fee-payments')
  journal(@CurrentUser() user: AuthUser, @Query('month') raw = '') {
    const { from, to } = monthBounds(parseParam(monthSchema, raw));
    return this.accounts.payments(
      schoolOf(user),
      between(feePayments.paidOn, from, to),
    );
  }

  @Get('fee-payments/:id/pdf')
  async receipt(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return new StreamableFile(await this.receipts.pdf(id, schoolOf(user)), {
      type: 'application/pdf',
    });
  }

  @Allow('fees.manage')
  @HttpCode(204)
  @Post('fee-payments/:id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: cancelReasonSchema })
    { reason }: z.infer<typeof cancelReasonSchema>,
  ) {
    return this.write(user, ip, 'cancel', id, { reason }, (sid) =>
      this.payments.cancel(user, sid, id, reason),
    );
  }

  @Post('fee-reminders')
  remind(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: feeReminderSchema })
    { studentIds }: z.infer<typeof feeReminderSchema>,
  ) {
    return this.write(
      user,
      ip,
      'remind',
      null,
      { students: studentIds.length },
      (sid) => this.payments.remind(sid, studentIds),
    );
  }
}
