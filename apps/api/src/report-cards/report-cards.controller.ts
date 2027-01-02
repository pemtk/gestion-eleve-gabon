import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  compareClassNames,
  appreciationSchema,
  publishReportCardsSchema,
  TRIMESTERS,
  type Trimester,
} from '@sge/shared';
import { z } from 'zod';
import { BrandingService } from '../branding/branding.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { classes, evaluations } from '../db/schema.js';
import { Allow } from '../school/access/school-access.js';
import { currentPeriod } from '../school/school-years.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { reportCardsPdf } from './pdf/report-cards-pdf.js';
import type { ReportCardScope } from './report-card-builder.service.js';
import { ReportCardsService } from './report-cards.service.js';

interface Asked {
  classId?: string;
  year?: string;
  trimester?: string;
}

/** Bulletins scolaires côté école : préparation par classe et par trimestre, publication, PDF. */
@Roles('etablissement')
@Allow('studies')
@Controller('school/report-cards')
export class ReportCardsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly cards: ReportCardsService,
    private readonly branding: BrandingService,
    private readonly policy: SchoolPolicy,
  ) {}

  /** Classe, année et trimestre demandés ; à défaut la première classe et la période en cours. */
  private async scope(sid: string, asked: Asked) {
    const current = await currentPeriod(this.db, sid);
    const groups = await this.db
      .select({ id: classes.id, name: classes.name })
      .from(classes)
      .where(eq(classes.schoolId, sid));
    groups.sort((a, b) => compareClassNames(a.name, b.name));
    const trimester = asked.trimester ?? current.trimester;
    if (!TRIMESTERS.includes(trimester as Trimester))
      throw new BadRequestException('Trimestre inconnu.');
    return {
      groups,
      current,
      scope: {
        schoolId: sid,
        classId: asked.classId ?? groups[0]?.id ?? '',
        year: asked.year ?? current.year,
        trimester: trimester as Trimester,
      } satisfies ReportCardScope,
    };
  }

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() asked: Asked) {
    const sid = schoolOf(user);
    const { groups, current, scope } = await this.scope(sid, asked);
    const graded = await this.db
      .selectDistinct({ year: evaluations.year })
      .from(evaluations)
      .where(eq(evaluations.schoolId, sid));
    return {
      classes: groups,
      years: [...new Set([current.year, ...graded.map((row) => row.year)])]
        .filter(Boolean)
        .sort()
        .reverse(),
      classId: scope.classId,
      year: scope.year,
      trimester: scope.trimester,
      rows: scope.classId ? await this.cards.rows(scope) : [],
    };
  }

  /** Un fichier pour toute la classe, ou pour un seul élève. */
  @Get('pdf')
  async pdf(
    @CurrentUser() user: AuthUser,
    @Query() asked: Asked & { studentId?: string },
  ): Promise<StreamableFile> {
    const sid = schoolOf(user);
    const { scope } = await this.scope(sid, asked);
    const cards = await this.cards.printable(scope, asked.studentId);
    const brand = await this.branding.forDocuments(sid);
    return new StreamableFile(await reportCardsPdf(brand, cards), {
      type: 'application/pdf',
    });
  }

  @Put(':studentId/appreciation')
  async appreciate(
    @CurrentUser() user: AuthUser,
    @Param('studentId') studentId: string,
    @Body({ schema: appreciationSchema })
    body: z.infer<typeof appreciationSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.cards.appreciate(sid, studentId, body);
    return { ok: true };
  }

  @Post('publish')
  async publish(
    @CurrentUser() user: AuthUser,
    @Body({ schema: publishReportCardsSchema })
    body: z.infer<typeof publishReportCardsSchema>,
  ) {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    return this.cards.publish({ schoolId, ...body });
  }
}
