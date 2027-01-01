import {
  Body,
  Controller,
  Get,
  Ip,
  NotFoundException,
  Post,
} from '@nestjs/common';
import {
  licenseCodeSchema,
  licenseNotice,
  type InstallationView,
  type LicenseNoticeView,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { AllowAnyAccess } from '../school/access/school-access.js';
import { readBackupReport } from './backup-report.js';
import { appVersion } from './edition.js';
import { WithoutLicense } from './license.guard.js';
import { LicenseSeatsService } from './license-seats.service.js';
import { LicenseService } from './license.service.js';

/** Installation chez un client : licence en place, places utilisées et dernière sauvegarde. */
@Controller()
export class InstallationController {
  constructor(
    private readonly license: LicenseService,
    private readonly seats: LicenseSeatsService,
    private readonly audit: AuditService,
  ) {}

  @Roles('admin')
  @Get('admin/installation')
  async view(): Promise<InstallationView> {
    this.assertLocal();
    const [current, usedSeats, backup] = await Promise.all([
      this.license.read(),
      this.seats.used(),
      readBackupReport(),
    ]);
    return { ...current, usedSeats, backup, version: appVersion() };
  }

  @Roles('admin')
  @WithoutLicense()
  @Post('admin/installation/license')
  async install(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: licenseCodeSchema })
    body: z.infer<typeof licenseCodeSchema>,
  ) {
    this.assertLocal();
    const { id } = await this.audit.traced(
      { action: 'license.install', resourceType: 'license', user, ip },
      () => this.license.install(body.code),
    );
    return { id };
  }

  /** Bandeau de tous les espaces ; la direction et l'administrateur sont prévenus avant l'échéance. */
  @AllowAnyAccess()
  @Get('license/notice')
  async notice(@CurrentUser() user: AuthUser): Promise<LicenseNoticeView> {
    if (!this.license.local) return { message: null, readOnly: false };
    const { license, state } = await this.license.read();
    const manager = user.role === 'admin' || !!user.access?.full;
    return {
      message: licenseNotice(state, license, manager),
      readOnly: !state.writable,
    };
  }

  private assertLocal() {
    if (!this.license.local) throw new NotFoundException();
  }
}
