import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { twoStepCodeBodySchema, twoStepSetupSchema } from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import { CurrentUser, type AuthUser } from '../../common/auth.js';
import { WithoutLicense } from '../../licensing/license.guard.js';
import { AllowAnyAccess } from '../../school/access/school-access.js';
import { TwoStepService } from './two-step.service.js';

type CodeBody = z.infer<typeof twoStepCodeBodySchema>;

/** Connexion en deux étapes du compte connecté, quel que soit son profil ; chaque changement est tracé. */
@AllowAnyAccess()
@WithoutLicense()
@Controller('me/two-step')
export class TwoStepController {
  constructor(
    private readonly twoStep: TwoStepService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  status(@CurrentUser() user: AuthUser) {
    return this.twoStep.status(user);
  }

  @Post('setup')
  @HttpCode(200)
  setup(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: twoStepSetupSchema })
    body: z.infer<typeof twoStepSetupSchema>,
  ) {
    return this.twoStep.setup(user, body.password, ip);
  }

  @Post('confirm')
  @HttpCode(200)
  confirm(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: twoStepCodeBodySchema }) body: CodeBody,
  ) {
    return this.traced(user, ip, 'enable', () =>
      this.twoStep.confirm(user, body.code, ip),
    );
  }

  @Post('recovery-codes')
  @HttpCode(200)
  renewCodes(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: twoStepCodeBodySchema }) body: CodeBody,
  ) {
    return this.traced(user, ip, 'codes', () =>
      this.twoStep.renewCodes(user, body.code, ip),
    );
  }

  @Post('disable')
  @HttpCode(200)
  disable(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: twoStepCodeBodySchema }) body: CodeBody,
  ) {
    return this.traced(user, ip, 'disable', () =>
      this.twoStep.disable(user, body.code, ip),
    );
  }

  private traced<T>(
    user: AuthUser,
    ip: string,
    action: string,
    fn: () => Promise<T>,
  ) {
    return this.audit.traced(
      {
        action: `auth.two_step.${action}`,
        resourceType: 'user',
        resourceId: user.sub,
        user,
        ip,
      },
      fn,
    );
  }
}
