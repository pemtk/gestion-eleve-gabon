import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Param,
  Post,
} from '@nestjs/common';
import {
  cancelReasonSchema,
  loanApprovalSchema,
  loanDeferSchema,
  loanRepaymentSchema,
  loanRequestSchema,
  paymentDetailsSchema,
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
import { StaffNoticesService } from '../../staff/portal/staff-notices.service.js';
import { LoansQueryService } from './loans-query.service.js';
import { LoansService } from './loans.service.js';

/** Avances et prêts au personnel. Demander, accorder et verser relèvent de trois droits distincts ; tout est tracé. */
@Roles('etablissement')
@Allow('loans.manage')
@Controller('school')
export class LoansController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly query: LoansQueryService,
    private readonly loans: LoansService,
    private readonly audit: AuditService,
    private readonly notices: StaffNoticesService,
  ) {}

  private traced<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: (schoolId: string) => Promise<T>,
    details?: Record<string, unknown>,
  ) {
    return this.audit.traced(
      {
        action: `loan.${action}`,
        resourceType: 'staff-loan',
        resourceId: id,
        user,
        ip,
        details,
      },
      () => fn(schoolOf(user)),
    );
  }
  private async write<T>(...args: Parameters<typeof this.traced<T>>) {
    await this.policy.assertWritable(schoolOf(args[0]));
    return this.traced(...args);
  }

  @Get('loans')
  list(@CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.traced(user, ip, 'list', null, (s) => this.query.list(s));
  }

  @Get('loans/:id')
  detail(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.traced(user, ip, 'read', id, (s) => this.query.detail(s, id));
  }

  @Post('loans')
  request(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: loanRequestSchema })
    body: z.infer<typeof loanRequestSchema>,
  ) {
    return this.write(
      user,
      ip,
      'request',
      null,
      (s) => this.loans.request(user, s, body),
      { loan: body },
    );
  }

  @Allow('loans.approve')
  @HttpCode(204)
  @Post('loans/:id/approve')
  async approve(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: loanApprovalSchema })
    body: z.infer<typeof loanApprovalSchema>,
  ) {
    await this.write(
      user,
      ip,
      'approve',
      id,
      (s) => this.loans.approve(user, s, id, body),
      { terms: body },
    );
    await this.notices.loanChanged(id);
  }

  @Allow('loans.approve')
  @HttpCode(204)
  @Post('loans/:id/refuse')
  async refuse(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: cancelReasonSchema })
    { reason }: z.infer<typeof cancelReasonSchema>,
  ) {
    await this.write(
      user,
      ip,
      'refuse',
      id,
      (s) => this.loans.refuse(user, s, id, reason),
      { reason },
    );
    await this.notices.loanChanged(id);
  }

  @Allow('loans.approve')
  @HttpCode(204)
  @Post('loans/:id/cancel')
  async cancel(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: cancelReasonSchema })
    { reason }: z.infer<typeof cancelReasonSchema>,
  ) {
    await this.write(
      user,
      ip,
      'cancel',
      id,
      (s) => this.loans.cancel(user, s, id, reason),
      { reason },
    );
    await this.notices.loanChanged(id);
  }

  @Allow('loans.approve')
  @HttpCode(204)
  @Post('loans/:id/defer')
  defer(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: loanDeferSchema }) body: z.infer<typeof loanDeferSchema>,
  ) {
    return this.write(
      user,
      ip,
      'defer',
      id,
      (s) => this.loans.defer(s, id, body.month, body.deferred),
      body,
    );
  }

  @Allow('payments.write')
  @HttpCode(204)
  @Post('loans/:id/disburse')
  async disburse(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: paymentDetailsSchema })
    body: z.infer<typeof paymentDetailsSchema>,
  ) {
    await this.write(
      user,
      ip,
      'disburse',
      id,
      (s) => this.loans.disburse(user, s, id, body),
      { payment: body },
    );
    await this.notices.loanChanged(id);
  }

  @Allow('payments.write')
  @Post('loans/:id/repayments')
  repay(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: loanRepaymentSchema })
    body: z.infer<typeof loanRepaymentSchema>,
  ) {
    const { amount, ...details } = body;
    return this.write(
      user,
      ip,
      'repay',
      id,
      (s) => this.loans.repay(user, s, id, amount, details),
      { payment: body },
    );
  }

  @Allow('payments.write')
  @HttpCode(204)
  @Post('loan-repayments/:id/cancel')
  cancelRepayment(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: cancelReasonSchema })
    { reason }: z.infer<typeof cancelReasonSchema>,
  ) {
    return this.write(
      user,
      ip,
      'repayment.cancel',
      id,
      (s) => this.loans.cancelRepayment(user, s, id, reason),
      { reason },
    );
  }
}
