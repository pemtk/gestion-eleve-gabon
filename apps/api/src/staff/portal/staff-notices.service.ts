import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import {
  longDate,
  monthLabel,
  type SchoolAccess,
  type SchoolPermission,
} from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import {
  payrollPeriods,
  payslips,
  salaryPayments,
  schoolAccess,
  staff,
  staffChangeRequests,
  staffLeaves,
  staffLoans,
  users,
} from '../../db/schema.js';
import {
  NotificationsService,
  type Notice,
} from '../../notifications/notifications.service.js';

const dateLabel = (iso: string) => longDate(new Date(`${iso}T12:00:00`));
const period = (leave: { startDate: string; endDate: string }) =>
  leave.startDate === leave.endDate
    ? dateLabel(leave.startDate)
    : `${dateLabel(leave.startDate)} au ${dateLabel(leave.endDate)}`;

/**
 * Alertes internes des ressources humaines. Aucun montant dans le texte (il s'affiche aussi sur un écran verrouillé),
 * et une alerte qui échoue n'annule jamais l'action qui l'a déclenchée.
 */
@Injectable()
export class StaffNoticesService {
  private readonly logger = new Logger('Alertes du personnel');
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly notifications: NotificationsService,
  ) {}

  leaveRequested(id: string, authorId: string) {
    return this.safely(async () => {
      const { leave, member } = await this.leave(id);
      await this.toHolders(
        member,
        'leave.approve',
        {
          kind: 'staff_leave_requested',
          params: {
            person: `${member.firstName} ${member.lastName}`,
            date: period(leave),
          },
          target: '/ecole/conges',
          dedupe: `leave:${id}`,
        },
        authorId,
      );
    });
  }

  leaveChanged(id: string) {
    return this.safely(async () => {
      const { leave, member } = await this.leave(id);
      await this.notifications.notify([member.userId], {
        kind: 'staff_leave_decided',
        params: { date: period(leave), status: leave.status },
        dedupe: `leave:${id}:${leave.status}`,
      });
    });
  }

  /** Absences sans justificatif d'une feuille de présence. */
  absences(schoolId: string, date: string, staffIds: string[]) {
    return this.safely(async () => {
      await this.notifications.notify(await this.accounts(schoolId, staffIds), {
        kind: 'staff_absence',
        params: { date: dateLabel(date) },
        dedupe: `staff-absence:${date}`,
      });
    });
  }

  payrollReady(schoolId: string, id: string, authorId: string) {
    return this.safely(async () => {
      const month = await this.monthOf(schoolId, id);
      await this.toHolders(
        { schoolId, campusId: null },
        'payroll.validate',
        {
          kind: 'staff_payroll_ready',
          params: { month: monthLabel(month) },
          target: `/ecole/paie/${id}`,
          dedupe: `payroll:${id}`,
        },
        authorId,
      );
    });
  }

  payslipsReady(schoolId: string, id: string) {
    return this.safely(async () => {
      const [month, slips] = await Promise.all([
        this.monthOf(schoolId, id),
        this.db
          .select({ staffId: payslips.staffId })
          .from(payslips)
          .where(
            and(eq(payslips.periodId, id), eq(payslips.schoolId, schoolId)),
          ),
      ]);
      const accounts = await this.accounts(
        schoolId,
        slips.map((slip) => slip.staffId),
      );
      await this.notifications.notify(accounts, {
        kind: 'staff_payslip',
        params: { month: monthLabel(month) },
        dedupe: `payslip:${id}`,
      });
    });
  }

  /** Salaire versé pour ces bulletins. */
  paid(schoolId: string, slipIds: string[]) {
    return this.safely(async () => {
      const rows = await this.db
        .select({
          id: salaryPayments.id,
          userId: staff.userId,
          month: payrollPeriods.month,
        })
        .from(salaryPayments)
        .innerJoin(staff, eq(staff.id, salaryPayments.staffId))
        .innerJoin(
          payrollPeriods,
          eq(payrollPeriods.id, salaryPayments.periodId),
        )
        .where(
          and(
            eq(salaryPayments.schoolId, schoolId),
            inArray(salaryPayments.payslipId, slipIds),
            isNull(salaryPayments.cancelledAt),
          ),
        );
      for (const { id, userId, month } of rows)
        await this.notifications.notify([userId], {
          kind: 'staff_paid',
          params: { month: monthLabel(month) },
          dedupe: `payment:${id}`,
        });
    });
  }

  loanChanged(id: string) {
    return this.safely(async () => {
      const [row] = await this.db
        .select({
          kind: staffLoans.kind,
          status: staffLoans.status,
          userId: staff.userId,
        })
        .from(staffLoans)
        .innerJoin(staff, eq(staff.id, staffLoans.staffId))
        .where(eq(staffLoans.id, id));
      await this.notifications.notify([row?.userId], {
        kind: 'staff_loan_changed',
        params: { label: row?.kind.toLowerCase(), status: row?.status },
        dedupe: `loan:${id}:${row?.status}`,
      });
    });
  }

  changeRequested(id: string, authorId: string) {
    return this.safely(async () => {
      const { member } = await this.change(id);
      await this.toHolders(
        member,
        'staff.write',
        {
          kind: 'staff_change_requested',
          params: { person: `${member.firstName} ${member.lastName}` },
          target: '/ecole/personnel?tab=demandes',
          dedupe: `change:${id}`,
        },
        authorId,
      );
    });
  }

  changeDecided(id: string) {
    return this.safely(async () => {
      const { request, member } = await this.change(id);
      await this.notifications.notify([member.userId], {
        kind: 'staff_change_decided',
        params: { status: request.status.toLowerCase() },
        dedupe: `change:${id}:${request.status}`,
      });
    });
  }

  /** Prévient les comptes de l'école qui ont ce droit (et, s'ils sont limités à un campus, celui de la personne). */
  async toHolders(
    about: { schoolId: string; campusId: string | null },
    permission: SchoolPermission,
    notice: Notice,
    exceptUserId?: string,
  ): Promise<void> {
    const rows = await this.db
      .select({ id: users.id, access: schoolAccess })
      .from(users)
      .leftJoin(schoolAccess, eq(schoolAccess.userId, users.id))
      .where(
        and(
          eq(users.schoolId, about.schoolId),
          eq(users.role, 'etablissement'),
          isNull(schoolAccess.revokedAt),
        ),
      );
    const holders = rows.filter(({ id, access }) => {
      if (id === exceptUserId) return false;
      if (!access) return true;
      return (
        (access.permissions as SchoolAccess['permissions']).includes(
          permission,
        ) &&
        (!access.campusId || access.campusId === about.campusId)
      );
    });
    await this.notifications.notify(
      holders.map((holder) => holder.id),
      notice,
    );
  }

  private async accounts(schoolId: string, staffIds: string[]) {
    if (!staffIds.length) return [];
    const rows = await this.db
      .select({ userId: staff.userId })
      .from(staff)
      .where(and(eq(staff.schoolId, schoolId), inArray(staff.id, staffIds)));
    return rows.map((row) => row.userId);
  }

  private async monthOf(schoolId: string, id: string): Promise<string> {
    const [row] = await this.db
      .select({ month: payrollPeriods.month })
      .from(payrollPeriods)
      .where(
        and(eq(payrollPeriods.id, id), eq(payrollPeriods.schoolId, schoolId)),
      );
    return row!.month;
  }

  private async leave(id: string) {
    const [row] = await this.db
      .select({ leave: staffLeaves, member: staff })
      .from(staffLeaves)
      .innerJoin(staff, eq(staff.id, staffLeaves.staffId))
      .where(eq(staffLeaves.id, id));
    return row!;
  }

  private async change(id: string) {
    const [row] = await this.db
      .select({ request: staffChangeRequests, member: staff })
      .from(staffChangeRequests)
      .innerJoin(staff, eq(staff.id, staffChangeRequests.staffId))
      .where(eq(staffChangeRequests.id, id));
    return row!;
  }

  private async safely(send: () => Promise<void>): Promise<void> {
    try {
      await send();
    } catch (e) {
      this.logger.error((e as Error).message);
    }
  }
}
