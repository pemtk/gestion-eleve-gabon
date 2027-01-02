import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import {
  trimesterLabel,
  type ReportCardContent,
  type ReportCardRow,
  type ReportCardStatus,
  type Trimester,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import { reportCards, studentParents, students } from '../db/schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { currentPeriod } from '../school/school-years.js';
import {
  ReportCardBuilder,
  type BuiltReportCard,
  type ReportCardScope,
} from './report-card-builder.service.js';

/** Ce qui change le bulletin d'un élève ; le nom d'un enseignant ou de la classe, lui, n'oblige pas à republier. */
const essence = (content: ReportCardContent) =>
  JSON.stringify([
    content.subjects.map((s) => [
      s.subject,
      s.coefficient,
      s.average,
      s.rank,
      s.classAverage,
      s.remark,
    ]),
    content.average,
    content.rank,
    content.ranked,
    content.yearly?.average ?? null,
    content.appreciation,
  ]);

/** Bulletins d'une classe : préparation, publication (contenu figé, familles prévenues) et impression. */
@Injectable()
export class ReportCardsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly builder: ReportCardBuilder,
    private readonly notifications: NotificationsService,
  ) {}

  async rows(scope: ReportCardScope): Promise<ReportCardRow[]> {
    const isCurrent =
      (await currentPeriod(this.db, scope.schoolId)).year === scope.year;
    return (await this.builder.build(scope)).map((built) => {
      const { student, card } = built;
      const status = this.status(built, isCurrent);
      const shown =
        status === 'Publié' ? card!.content : (built.content ?? card?.content);
      return {
        studentId: student.id,
        name: `${student.lastName} ${student.firstName}`,
        number: student.number,
        average: shown?.average ?? null,
        rank: shown?.rank ?? null,
        subjects: shown?.subjects.length ?? 0,
        appreciation: card?.appreciation ?? '',
        status,
        publishedAt: card?.publishedAt?.toISOString() ?? null,
      };
    });
  }

  /** Une année passée garde ses bulletins tels quels : les coefficients ont pu changer depuis. */
  private status(
    { card, content }: BuiltReportCard,
    isCurrent: boolean,
  ): ReportCardStatus {
    if (!card?.content) return content ? 'À publier' : 'Sans note';
    return isCurrent && content && essence(content) !== essence(card.content)
      ? 'À republier'
      : 'Publié';
  }

  /** Appréciation générale de la direction ou du conseil de classe. */
  async appreciate(
    schoolId: string,
    studentId: string,
    body: { year: string; trimester: Trimester; text: string },
  ): Promise<void> {
    const [student] = await this.db
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, studentId), eq(students.schoolId, schoolId)));
    if (!student) throw new NotFoundException('Élève introuvable.');
    await this.db
      .insert(reportCards)
      .values({
        id: randomUUID(),
        schoolId,
        studentId,
        year: body.year,
        trimester: body.trimester,
        appreciation: body.text,
      })
      .onConflictDoUpdate({
        target: [
          reportCards.studentId,
          reportCards.year,
          reportCards.trimester,
        ],
        set: { appreciation: body.text },
      });
  }

  /** Publie ou republie les bulletins de la classe qui ont changé ; les élèves sans note sont laissés de côté. */
  async publish(scope: ReportCardScope): Promise<{ published: number }> {
    const isCurrent =
      (await currentPeriod(this.db, scope.schoolId)).year === scope.year;
    const ready = (await this.builder.build(scope)).filter((built) =>
      ['À publier', 'À republier'].includes(this.status(built, isCurrent)),
    );
    if (!ready.length)
      throw new BadRequestException(
        'Aucun bulletin à publier : rien n’a changé, ou aucune note n’est saisie pour ce trimestre.',
      );
    const publishedAt = new Date();
    const saved = await this.db
      .insert(reportCards)
      .values(
        ready.map(({ student, content }) => ({
          id: randomUUID(),
          schoolId: scope.schoolId,
          studentId: student.id,
          year: scope.year,
          trimester: scope.trimester,
          content,
          publishedAt,
        })),
      )
      .onConflictDoUpdate({
        target: [
          reportCards.studentId,
          reportCards.year,
          reportCards.trimester,
        ],
        set: {
          content: sql`excluded.content`,
          publishedAt: sql`excluded.published_at`,
        },
      })
      .returning({ id: reportCards.id, studentId: reportCards.studentId });
    await this.announce(
      ready.map(({ student }) => student),
      new Map(saved.map((row) => [row.studentId, row.id])),
      scope.trimester,
    );
    return { published: saved.length };
  }

  /** Les familles sont prévenues à la première publication ; une republication ne renvoie pas de message. */
  private async announce(
    published: BuiltReportCard['student'][],
    cardIds: Map<string, string>,
    trimester: string,
  ) {
    const label = trimesterLabel(trimester);
    const links = await this.db
      .select()
      .from(studentParents)
      .where(
        inArray(
          studentParents.studentId,
          published.map((student) => student.id),
        ),
      );
    for (const student of published) {
      const dedupe = `bulletin:${cardIds.get(student.id)}`;
      await this.notifications.notify([student.userId], {
        kind: 'report_card_student',
        params: { label },
        target: '/resultats',
        dedupe: `${dedupe}:eleve`,
      });
      await this.notifications.notify(
        links
          .filter((link) => link.studentId === student.id)
          .map((link) => link.parentUserId),
        {
          kind: 'report_card_parent',
          params: { firstName: student.firstName, label },
          target: `/resultats?kid=${student.id}`,
          dedupe,
        },
      );
    }
  }

  /** Bulletins à imprimer : la version publiée si elle est à jour, sinon une version provisoire. */
  async printable(scope: ReportCardScope, studentId?: string) {
    const isCurrent =
      (await currentPeriod(this.db, scope.schoolId)).year === scope.year;
    const cards = (await this.builder.build(scope))
      .filter(({ student }) => !studentId || student.id === studentId)
      .flatMap((built) => {
        const final = this.status(built, isCurrent) === 'Publié';
        const content = final ? built.card!.content : built.content;
        return content
          ? [{ content, date: final ? built.card!.publishedAt : null }]
          : [];
      });
    if (!cards.length)
      throw new NotFoundException('Aucune note sur ce trimestre.');
    return cards;
  }
}
