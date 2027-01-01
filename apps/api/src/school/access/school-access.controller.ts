import { Body, Controller, Get, Ip, Param, Post, Put } from '@nestjs/common';
import {
  schoolAccessInviteSchema,
  schoolAccessSchema,
  type SchoolAccess,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { SchoolPolicy } from '../school.policy.js';
import { AllowAnyAccess } from './school-access.js';
import { SchoolAccessService } from './school-access.service.js';

/** Accès à l'espace établissement. Sauf la lecture de ses propres droits, tout est réservé à la direction et tracé. */
@Roles('etablissement')
@Controller('school')
export class SchoolAccessController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly accesses: SchoolAccessService,
    private readonly audit: AuditService,
  ) {}

  /** Droits de la personne connectée (menu et boutons affichés). */
  @AllowAnyAccess()
  @Get('access')
  mine(@CurrentUser() user: AuthUser): SchoolAccess {
    return user.access!;
  }

  @Get('accesses')
  list(@CurrentUser() user: AuthUser) {
    return this.accesses.list(user, schoolOf(user));
  }

  @Post('accesses')
  async invite(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: schoolAccessInviteSchema })
    body: z.infer<typeof schoolAccessInviteSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const created = await this.accesses.invite(sid, body);
    await this.audit.record({
      action: 'access.invite',
      resourceType: 'access',
      resourceId: created.id,
      user,
      ip,
      details: this.rights(body),
    });
    return created;
  }

  @Put('accesses/:id')
  async update(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: schoolAccessSchema })
    body: z.infer<typeof schoolAccessSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.traced(user, ip, 'access.update', id, this.rights(body), () =>
      this.accesses.update(user, sid, id, body),
    );
  }

  /** Retirer un accès reste possible même quand l'abonnement est suspendu : c'est une mesure de sécurité. */
  @Post('accesses/:id/revoke')
  revoke(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.traced(user, ip, 'access.revoke', id, undefined, () =>
      this.accesses.revoke(user, schoolOf(user), id),
    );
  }

  @Post('accesses/:id/restore')
  async restore(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.traced(user, ip, 'access.restore', id, undefined, () =>
      this.accesses.restore(user, sid, id),
    );
  }

  @Post('accesses/:id/resend')
  async resend(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.traced(user, ip, 'access.resend', id, undefined, () =>
      this.accesses.resend(user, sid, id),
    );
  }

  private rights({
    profile,
    permissions,
    campusId,
  }: z.infer<typeof schoolAccessSchema>) {
    return { profile, permissions, campusId };
  }

  private async traced(
    user: AuthUser,
    ip: string,
    action: string,
    id: string,
    details: Record<string, unknown> | undefined,
    fn: () => Promise<void>,
  ) {
    await this.audit.traced(
      { action, resourceType: 'access', resourceId: id, user, ip, details },
      fn,
    );
    return { ok: true };
  }
}
