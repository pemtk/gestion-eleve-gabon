import {
  Body,
  Controller,
  Get,
  Ip,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import {
  licenseDecisionSchema,
  licenseInputSchema,
  type LicenseInput,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { LicenseIssuerService } from './license-issuer.service.js';
import { LicenseService } from './license.service.js';

/** Registre des licences, sur la plateforme de l'éditeur seulement : une installation cliente ne peut pas en émettre. */
@Roles('admin')
@Controller('admin/licenses')
export class AdminLicensesController {
  constructor(
    private readonly license: LicenseService,
    private readonly issuer: LicenseIssuerService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  register() {
    this.assertPublisher();
    return this.issuer.register();
  }

  @Post()
  issue(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: licenseInputSchema }) body: LicenseInput,
  ) {
    this.assertPublisher();
    return this.audit.traced(
      {
        action: 'license.issue',
        resourceType: 'license',
        resourceId: body.installationId,
        user,
        ip,
      },
      () => this.issuer.issue(user, body),
    );
  }

  @Post(':id/decision')
  async decide(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: licenseDecisionSchema })
    body: z.infer<typeof licenseDecisionSchema>,
  ) {
    this.assertPublisher();
    await this.audit.traced(
      {
        action: 'license.decision',
        resourceType: 'license',
        resourceId: id,
        user,
        ip,
        details: { decision: body.decision },
      },
      () => this.issuer.decide(id, body.decision),
    );
    return { ok: true };
  }

  private assertPublisher() {
    if (this.license.local) throw new NotFoundException();
  }
}
