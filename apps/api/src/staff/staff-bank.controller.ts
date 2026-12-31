import { Body, Controller, Delete, Get, Ip, Param, Put } from '@nestjs/common';
import { bankDetailsSchema, type BankDetails } from '@sge/shared';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { staffScope } from './staff-access.service.js';
import { StaffBankService } from './staff-bank.service.js';

/** Coordonnées bancaires du personnel : un droit à part, et chaque lecture est tracée. */
@Roles('etablissement')
@Allow('bank.manage')
@Controller('school/staff/:id/bank')
export class StaffBankController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly bank: StaffBankService,
    private readonly audit: AuditService,
  ) {}

  private trace<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string,
    fn: () => Promise<T>,
  ) {
    return this.audit.traced(
      {
        action: `staff.bank.${action}`,
        resourceType: 'staff',
        resourceId: id,
        user,
        ip,
      },
      fn,
    );
  }

  @Get()
  async read(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return {
      details: await this.trace(user, ip, 'read', id, () =>
        this.bank.of(staffScope(user), id),
      ),
    };
  }

  @Put()
  async save(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: bankDetailsSchema }) body: BankDetails,
  ) {
    await this.policy.assertWritable(schoolOf(user));
    await this.trace(user, ip, 'save', id, () =>
      this.bank.save(user, staffScope(user), id, body),
    );
    return { ok: true };
  }

  @Delete()
  async remove(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.policy.assertWritable(schoolOf(user));
    await this.trace(user, ip, 'remove', id, () =>
      this.bank.remove(user, staffScope(user), id),
    );
    return { ok: true };
  }
}
