import {
  Controller,
  Get,
  Ip,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { WithoutLicense } from '../licensing/license.guard.js';
import { ActivationCodesService } from './activation-codes.service.js';
import { manualCodes } from './manual-codes.js';

/** Codes d'activation remis en main propre : direction (son école) et administrateur, sur un serveur sans SMS seulement. */
@Roles('etablissement', 'admin')
@Controller('activation-codes')
export class ActivationCodesController {
  constructor(
    private readonly codes: ActivationCodesService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  accounts(@CurrentUser() user: AuthUser, @Query('q') search?: string) {
    this.assertManual();
    return this.codes.accounts(
      user,
      String(search ?? '')
        .trim()
        .slice(0, 80),
    );
  }

  @WithoutLicense()
  @Post(':userId')
  create(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('userId') id: string,
  ) {
    this.assertManual();
    return this.audit.traced(
      {
        action: 'auth.code.manual',
        resourceType: 'user',
        resourceId: id,
        user,
        ip,
      },
      () => this.codes.create(user, id),
    );
  }

  private assertManual() {
    if (!manualCodes()) throw new NotFoundException();
  }
}
