import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { PublishedReportCard } from '@sge/shared';
import { BrandingService } from '../branding/branding.service.js';
import { CurrentUser, Public, Roles, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { reportCards, studentParents, students } from '../db/schema.js';
import { signatureOf, verifySignature } from '../files/signing.js';
import { reportCardsPdf } from './pdf/report-cards-pdf.js';

const LINK_SECONDS = 300;
const signedName = (id: string) => `report-card:${id}`;

/** Bulletins publiés, pour l'élève et ses parents rattachés ; le PDF s'ouvre par un lien signé de cinq minutes. */
@Controller()
export class MyReportCardsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly branding: BrandingService,
  ) {}

  /** Bulletins publiés que cette personne a le droit de voir. */
  private async visible(user: AuthUser) {
    const columns = { card: reportCards };
    if (user.role === 'parent')
      return this.db
        .select(columns)
        .from(reportCards)
        .innerJoin(
          studentParents,
          and(
            eq(studentParents.studentId, reportCards.studentId),
            eq(studentParents.parentUserId, user.sub),
          ),
        )
        .where(isNotNull(reportCards.publishedAt))
        .orderBy(desc(reportCards.year), desc(reportCards.trimester));
    return this.db
      .select(columns)
      .from(reportCards)
      .innerJoin(
        students,
        and(
          eq(students.id, reportCards.studentId),
          eq(students.userId, user.sub),
        ),
      )
      .where(isNotNull(reportCards.publishedAt))
      .orderBy(desc(reportCards.year), desc(reportCards.trimester));
  }

  @Roles('parent', 'eleve')
  @Get('me/report-cards')
  async list(
    @CurrentUser() user: AuthUser,
    @Query('studentId') studentId?: string,
  ): Promise<PublishedReportCard[]> {
    return (await this.visible(user))
      .filter(({ card }) => !studentId || card.studentId === studentId)
      .map(({ card }) => ({
        id: card.id,
        year: card.year,
        trimester: card.trimester,
        average: card.content!.average,
        rank: card.content!.rank,
        ranked: card.content!.ranked,
        publishedAt: card.publishedAt!.toISOString(),
      }));
  }

  @Roles('parent', 'eleve')
  @Get('me/report-cards/:id/url')
  async url(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    if (!(await this.visible(user)).some(({ card }) => card.id === id))
      throw new NotFoundException('Bulletin introuvable.');
    const expires = Math.floor(Date.now() / 1000) + LINK_SECONDS;
    const base = process.env.API_PUBLIC_URL ?? '/api';
    return {
      url: `${base}/report-cards/${id}/content?exp=${expires}&sig=${signatureOf(signedName(id), expires)}`,
    };
  }

  @Public()
  @Get('report-cards/:id/content')
  async content(
    @Param('id') id: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
  ) {
    if (!verifySignature(signedName(id), Number(exp), sig ?? ''))
      throw new NotFoundException('Lien expiré ou invalide.');
    const [card] = await this.db
      .select()
      .from(reportCards)
      .where(and(eq(reportCards.id, id), isNotNull(reportCards.publishedAt)));
    if (!card?.content) throw new NotFoundException('Bulletin introuvable.');
    const brand = await this.branding.forDocuments(card.schoolId);
    return new StreamableFile(
      await reportCardsPdf(brand, [
        { content: card.content, date: card.publishedAt },
      ]),
      {
        type: 'application/pdf',
        disposition: `attachment; filename="bulletin-${card.trimester}.pdf"`,
      },
    );
  }
}
