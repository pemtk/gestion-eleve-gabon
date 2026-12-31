import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Ip,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { payItemSchema, payrollSettingsSchema } from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { getSetting, setSetting } from '../db/settings.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { PayItemsService } from './pay-items.service.js';

/** Réglages de la paie : rubriques et nombre de jours d'un mois payé. */
@Roles('etablissement')
@Allow('payroll.prepare')
@Controller('school')
export class PayItemsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly items: PayItemsService,
    private readonly audit: AuditService,
  ) {}

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: (schoolId: string) => Promise<T>,
    details?: Record<string, unknown>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.audit.traced(
      {
        action: `payroll.${action}`,
        resourceType: 'pay-item',
        resourceId: id,
        user,
        ip,
        details,
      },
      () => fn(sid),
    );
  }

  @Get('pay-items')
  list(@CurrentUser() user: AuthUser) {
    return this.items.list(schoolOf(user));
  }

  @Post('pay-items')
  create(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: payItemSchema }) body: z.infer<typeof payItemSchema>,
  ) {
    return this.write(
      user,
      ip,
      'item.create',
      null,
      (s) => this.items.create(s, body),
      { item: body },
    );
  }

  @Put('pay-items/:id')
  async update(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: payItemSchema }) body: z.infer<typeof payItemSchema>,
  ) {
    await this.write(
      user,
      ip,
      'item.update',
      id,
      (s) => this.items.update(s, id, body),
      { item: body },
    );
    return { ok: true };
  }

  @Delete('pay-items/:id')
  async remove(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    await this.write(user, ip, 'item.delete', id, (s) =>
      this.items.remove(s, id),
    );
    return { ok: true };
  }

  @Get('payroll-settings')
  settings(@CurrentUser() user: AuthUser) {
    return getSetting(this.db, schoolOf(user), 'payroll');
  }

  @Put('payroll-settings')
  async saveSettings(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: payrollSettingsSchema })
    body: z.infer<typeof payrollSettingsSchema>,
  ) {
    await this.write(
      user,
      ip,
      'settings',
      null,
      (s) => setSetting(this.db, s, 'payroll', body),
      body,
    );
    return body;
  }
}
