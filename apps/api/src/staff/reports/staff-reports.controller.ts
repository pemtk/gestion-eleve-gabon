import {
  Controller,
  ForbiddenException,
  Get,
  Ip,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  REPORT_FORMATS,
  reportFilterSchema,
  STAFF_REPORT_KINDS,
  STAFF_REPORTS,
  type ReportFormat,
  type StaffReport,
  type StaffReportKind,
} from '@sge/shared';
import { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { Allow, hasPermission } from '../../school/access/school-access.js';
import { staffScope } from '../staff-access.service.js';
import { parseParam } from '../time/params.js';
import { reportCsv } from './report-csv.js';
import { BrandingService } from '../../branding/branding.service.js';
import type { DocumentBrand } from '../../branding/document-brand.js';
import { reportPdf } from './report-pdf.js';
import { reportXlsx } from './report-xlsx.js';
import { StaffReportsService } from './staff-reports.service.js';

const kindSchema = z.enum(STAFF_REPORT_KINDS, 'Rapport inconnu.');
const formatSchema = z.enum(REPORT_FORMATS, 'Format inconnu.');
const FILES: Record<
  ReportFormat,
  {
    type: string;
    build: (
      report: StaffReport,
      brand: DocumentBrand,
    ) => Buffer | Promise<Buffer>;
  }
> = {
  pdf: { type: 'application/pdf', build: reportPdf },
  xlsx: {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    build: reportXlsx,
  },
  csv: {
    type: 'text/csv; charset=utf-8',
    build: (report) => Buffer.from(`\ufeff${reportCsv(report)}`),
  },
};

/** Rapports du personnel, à l'écran ou en fichier. Chaque rapport vérifie son propre droit, et chaque lecture est tracée. */
@Roles('etablissement')
@Allow('staff.read', 'hours.validate')
@Controller('school')
export class StaffReportsController {
  constructor(
    private readonly reports: StaffReportsService,
    private readonly audit: AuditService,
    private readonly branding: BrandingService,
  ) {}

  @Get('staff-report-options')
  options(@CurrentUser() user: AuthUser) {
    return this.reports.options(staffScope(user));
  }

  @Get('staff-reports/:kind')
  read(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('kind') kind: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.build(user, ip, 'read', kind, query);
  }

  @Get('staff-reports/:kind/:format')
  async file(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('kind') kind: string,
    @Param('format') rawFormat: string,
    @Query() query: Record<string, unknown>,
  ): Promise<StreamableFile> {
    const format = parseParam(formatSchema, rawFormat);
    const report = await this.build(user, ip, `export.${format}`, kind, query);
    const { type, build } = FILES[format];
    const brand = await this.branding.forDocuments(schoolOf(user));
    return new StreamableFile(await build(report, brand), { type });
  }

  private build(
    user: AuthUser,
    ip: string,
    action: string,
    rawKind: string,
    query: Record<string, unknown>,
  ): Promise<StaffReport> {
    const kind: StaffReportKind = parseParam(kindSchema, rawKind);
    const filter = parseParam(reportFilterSchema, query);
    if (!hasPermission(user, STAFF_REPORTS[kind].permission))
      throw new ForbiddenException('Votre accès ne permet pas ce rapport.');
    return this.audit.traced(
      {
        action: `staff.report.${action}`,
        resourceType: 'staff-report',
        resourceId: kind,
        user,
        ip,
        details: filter,
      },
      () => this.reports.report(staffScope(user), kind, filter),
    );
  }
}
