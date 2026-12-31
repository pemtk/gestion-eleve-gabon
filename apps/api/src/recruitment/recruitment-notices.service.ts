import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { addDays, APPLICATION_STEPS, longDate, todayIso } from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import { jobApplications, jobInterviews, jobOpenings } from '../db/schema.js';
import { StaffNoticesService } from '../staff/portal/staff-notices.service.js';

const nameOf = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`;

/** Alertes du recrutement : nouvelle candidature, et rappel des entretiens du jour et du lendemain. */
@Injectable()
export class RecruitmentNoticesService {
  private readonly logger = new Logger('Alertes du recrutement');
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly notices: StaffNoticesService,
  ) {}

  /** Une alerte qui échoue n'annule jamais l'enregistrement de la candidature. */
  async received(id: string, authorId: string) {
    try {
      const [row] = await this.db
        .select({ application: jobApplications, title: jobOpenings.title })
        .from(jobApplications)
        .leftJoin(jobOpenings, eq(jobOpenings.id, jobApplications.openingId))
        .where(eq(jobApplications.id, id));
      if (!row) return;
      await this.notices.toHolders(
        { schoolId: row.application.schoolId, campusId: null },
        'recruitment.manage',
        {
          kind: 'staff_application',
          params: {
            person: nameOf(row.application),
            title: row.title ?? 'candidature spontanée',
          },
          target: `/ecole/recrutement/${id}`,
          dedupe: `application:${id}`,
        },
        authorId,
      );
    } catch (e) {
      this.logger.error((e as Error).message);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async remind() {
    const today = todayIso();
    const rows = await this.db
      .select({ interview: jobInterviews, application: jobApplications })
      .from(jobInterviews)
      .innerJoin(
        jobApplications,
        eq(jobApplications.id, jobInterviews.applicationId),
      )
      .where(
        and(
          inArray(jobInterviews.date, [today, addDays(today, 1)]),
          isNull(jobInterviews.rating),
          inArray(jobApplications.status, [...APPLICATION_STEPS]),
        ),
      );
    for (const { interview, application } of rows)
      try {
        await this.notices.toHolders(
          { schoolId: interview.schoolId, campusId: null },
          'recruitment.manage',
          {
            kind: 'staff_interview',
            params: {
              person: nameOf(application),
              date: `${longDate(new Date(`${interview.date}T12:00:00`))} à ${interview.time}`,
            },
            target: `/ecole/recrutement/${application.id}`,
            dedupe: `interview:${interview.id}:${interview.date}`,
          },
        );
      } catch (e) {
        this.logger.error((e as Error).message);
      }
  }
}
