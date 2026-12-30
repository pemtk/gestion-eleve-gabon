import { Body, Controller, Delete, Get, Ip, Param, Post } from '@nestjs/common';
import {
  contractEndSchema,
  contractInputSchema,
  contractSignSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { StaffContractsService } from './staff-contracts.service.js';

/** Contrats du personnel. Seule la lecture par personne donne les montants, et chacune est inscrite au journal d'audit. */
@Roles('etablissement')
@Controller('school')
export class StaffContractsController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly contracts: StaffContractsService,
    private readonly audit: AuditService,
  ) {}

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string,
    fn: (schoolId: string) => Promise<T>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.audit.traced(
      { action, resourceType: 'staff-contract', resourceId: id, user, ip },
      () => fn(sid),
    );
  }

  @Get('staff-contracts')
  alerts(@CurrentUser() user: AuthUser) {
    return this.contracts.alerts(schoolOf(user));
  }

  @Get('staff/:id/contracts')
  ofMember(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.audit.traced(
      {
        action: 'staff.salary.read',
        resourceType: 'staff',
        resourceId: id,
        user,
        ip,
      },
      () => this.contracts.ofMember(schoolOf(user), id),
    );
  }

  @Post('staff/:id/contracts')
  create(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: contractInputSchema })
    body: z.infer<typeof contractInputSchema>,
  ) {
    return this.write(user, ip, 'staff.contract.create', id, (sid) =>
      this.contracts.create(user, sid, id, body),
    );
  }

  @Post('staff-contracts/:id/sign')
  async sign(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: contractSignSchema })
    body: z.infer<typeof contractSignSchema>,
  ) {
    await this.write(user, ip, 'staff.contract.sign', id, (sid) =>
      this.contracts.sign(user, sid, id, body.signedOn),
    );
    return { ok: true };
  }

  @Post('staff-contracts/:id/terminate')
  async terminate(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: contractEndSchema })
    body: z.infer<typeof contractEndSchema>,
  ) {
    await this.write(user, ip, 'staff.contract.terminate', id, (sid) =>
      this.contracts.terminate(user, sid, id, body),
    );
    return { ok: true };
  }

  @Delete('staff-contracts/:id')
  async remove(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'staff.contract.delete', id, (sid) =>
      this.contracts.removeUnsigned(user, sid, id),
    );
    return { ok: true };
  }
}
