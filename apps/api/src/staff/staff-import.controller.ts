import { Body, Controller, HttpCode, Ip, Post } from '@nestjs/common';
import { staffImportSchema } from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { staffScope } from './staff-access.service.js';
import { StaffImportService } from './staff-import.service.js';

type ImportBody = z.infer<typeof staffImportSchema>;

/** Import du personnel depuis un fichier : vérification, puis enregistrement. */
@Roles('etablissement')
@Allow('staff.write')
@Controller('school/staff-import')
export class StaffImportController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly imports: StaffImportService,
    private readonly audit: AuditService,
  ) {}

  /** Dit quelles lignes posent problème, sans rien enregistrer. */
  @HttpCode(200)
  @Post('check')
  check(
    @CurrentUser() user: AuthUser,
    @Body({ schema: staffImportSchema }) { rows }: ImportBody,
  ) {
    return this.imports.check(staffScope(user), rows);
  }

  @HttpCode(200)
  @Post()
  async import(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: staffImportSchema }) { rows }: ImportBody,
  ) {
    await this.policy.assertWritable(schoolOf(user));
    const result = await this.imports.import(user, staffScope(user), rows);
    await this.audit.record({
      action: 'staff.import',
      resourceType: 'staff',
      outcome: result.created ? 'ok' : 'refuse',
      user,
      ip,
      details: { created: result.created, errors: result.errors.length },
    });
    return result;
  }
}
