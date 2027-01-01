import { Body, Controller, Get, Ip, Put, StreamableFile } from '@nestjs/common';
import { brandingSchema, type SchoolBranding } from '@sge/shared';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { payslipsPdf } from '../payroll/pdf/payslips-pdf.js';
import { AllowAnyAccess } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { BrandingService } from './branding.service.js';
import { samplePayslip } from './sample-payslip.js';

/** Identité de l'école. Le réglage est réservé à la direction (aucun droit d'accès limité ne l'ouvre). */
@Roles('etablissement')
@Controller()
export class BrandingController {
  constructor(
    private readonly branding: BrandingService,
    private readonly policy: SchoolPolicy,
    private readonly audit: AuditService,
  ) {}

  @Get('school/branding')
  read(@CurrentUser() user: AuthUser) {
    return this.branding.read(schoolOf(user));
  }

  @Put('school/branding')
  async save(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: brandingSchema }) body: SchoolBranding,
  ) {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    await this.audit.traced(
      {
        action: 'branding.update',
        resourceType: 'school',
        resourceId: schoolId,
        user,
        ip,
      },
      () => this.branding.save(user, schoolId, body),
    );
    return { ok: true };
  }

  @Get('school/branding/sample.pdf')
  async sample(@CurrentUser() user: AuthUser): Promise<StreamableFile> {
    const brand = await this.branding.forDocuments(schoolOf(user));
    return new StreamableFile(
      await payslipsPdf(brand, new Date(), [samplePayslip()]),
      { type: 'application/pdf' },
    );
  }

  /** Nom, couleur et logo affichés dans l'espace de toute personne rattachée à l'école. */
  @Roles('etablissement', 'enseignant', 'personnel')
  @AllowAnyAccess()
  @Get('me/branding')
  mine(@CurrentUser() user: AuthUser) {
    return this.branding.forApp(schoolOf(user));
  }
}
