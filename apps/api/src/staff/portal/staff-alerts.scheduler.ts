import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { monthLabel, todayIso } from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import {
  organizations,
  staff,
  staffLoans,
  teachingSessions,
} from '../../db/schema.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { LoansQueryService } from '../../payroll/loans/loans-query.service.js';
import { StaffContractsService } from '../staff-contracts.service.js';
import { StaffNoticesService } from './staff-notices.service.js';

/** Alertes du personnel liées au calendrier : contrats à traiter, heures à valider, échéances de prêt. Chacune part une seule fois. */
@Injectable()
export class StaffAlertsScheduler {
  private readonly logger = new Logger('Alertes du personnel');
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly contracts: StaffContractsService,
    private readonly loans: LoansQueryService,
    private readonly notices: StaffNoticesService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async run() {
    const schools = await this.db
      .selectDistinct({ id: organizations.id })
      .from(organizations)
      .innerJoin(staff, eq(staff.schoolId, organizations.id));
    for (const { id } of schools)
      try {
        await this.contractsToHandle(id);
        await this.hoursToValidate(id);
        await this.loansDue(id);
      } catch (e) {
        // Une école en erreur n'empêche pas les alertes des autres.
        this.logger.error((e as Error).message);
      }
  }

  private async contractsToHandle(schoolId: string) {
    const alerts = await this.contracts.alerts({
      schoolId,
      campusId: null,
      salary: false,
    });
    if (!alerts.length) return;
    const campusOf = new Map(
      (
        await this.db
          .select({ id: staff.id, campusId: staff.campusId })
          .from(staff)
          .where(eq(staff.schoolId, schoolId))
      ).map((member) => [member.id, member.campusId]),
    );
    for (const alert of alerts)
      await this.notices.toHolders(
        { schoolId, campusId: campusOf.get(alert.staffId) ?? null },
        'staff.read',
        {
          kind: 'staff_contract_action',
          params: {
            person: alert.staffName,
            status: alert.state.toLowerCase(),
          },
          target: '/ecole/personnel?tab=contrats',
          dedupe: `contract:${alert.id}:${alert.state}`,
        },
      );
  }

  /** Cours suivis d'un mois terminé dont les heures ne sont pas validées. */
  private async hoursToValidate(schoolId: string) {
    const month = sql<string>`to_char(${teachingSessions.date}, 'YYYY-MM')`;
    const rows = await this.db
      .selectDistinct({ month })
      .from(teachingSessions)
      .where(
        and(
          eq(teachingSessions.schoolId, schoolId),
          isNull(teachingSessions.validatedAt),
          sql`${teachingSessions.status} <> 'Annulé'`,
          sql`${teachingSessions.date} < date_trunc('month', ${todayIso()}::date)`,
        ),
      );
    for (const row of rows)
      await this.notices.toHolders(
        { schoolId, campusId: null },
        'hours.validate',
        {
          kind: 'staff_hours_to_validate',
          params: { month: monthLabel(row.month) },
          target: `/ecole/heures?mois=${row.month}`,
          dedupe: `hours:${schoolId}:${row.month}`,
        },
      );
  }

  private async loansDue(schoolId: string) {
    const month = todayIso().slice(0, 7);
    const rows = await this.db
      .select({
        id: staffLoans.id,
        kind: staffLoans.kind,
        userId: staff.userId,
      })
      .from(staffLoans)
      .innerJoin(staff, eq(staff.id, staffLoans.staffId))
      .where(
        and(eq(staffLoans.schoolId, schoolId), eq(staffLoans.status, 'Versé')),
      );
    for (const { id, kind, userId } of rows) {
      if (!userId) continue;
      const { schedule } = await this.loans.detail(schoolId, id);
      const due = schedule.find((line) => line.month === month);
      if (!due || due.deferred) continue;
      await this.notifications.notify([userId], {
        kind: 'staff_loan_due',
        params: { label: kind.toLowerCase(), month: monthLabel(month) },
        dedupe: `loan-due:${id}:${month}`,
      });
    }
  }
}
