import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, sql, sum } from 'drizzle-orm';
import type {
  Payslip,
  PayrollPeriod,
  PayrollPeriodDetail,
  PayrollStatus,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import {
  organizations,
  payAdjustments,
  payrollPeriods,
  payrollRevisions,
  payslips,
  users,
} from '../db/schema.js';
import { SalaryPaymentsService } from './payments/salary-payments.service.js';

/** Versements non annulés d'un bulletin. */
const paidOf = sql<string>`(select coalesce(sum(p.amount), 0) from salary_payments p where p.payslip_id = payslips.id and p.cancelled_at is null)`;

/** Lecture de la paie. Toutes ces réponses contiennent des salaires : à n'appeler que d'une route qui trace la lecture. */
@Injectable()
export class PayrollQueryService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly payments: SalaryPaymentsService,
  ) {}

  async periods(schoolId: string, id?: string): Promise<PayrollPeriod[]> {
    const rows = await this.db
      .select({
        id: payrollPeriods.id,
        month: payrollPeriods.month,
        status: payrollPeriods.status,
        closedAt: payrollPeriods.closedAt,
        payslips: count(payslips.id),
        gross: sum(payslips.gross),
        net: sum(payslips.net),
        employer: sum(payslips.employer),
        paid: sql<string>`(select coalesce(sum(p.amount), 0) from salary_payments p where p.period_id = payroll_periods.id and p.cancelled_at is null)`,
      })
      .from(payrollPeriods)
      .leftJoin(payslips, eq(payslips.periodId, payrollPeriods.id))
      .where(
        and(
          eq(payrollPeriods.schoolId, schoolId),
          id ? eq(payrollPeriods.id, id) : undefined,
        ),
      )
      .groupBy(payrollPeriods.id)
      .orderBy(desc(payrollPeriods.month));
    return rows.map((row) => ({
      ...row,
      status: row.status as PayrollStatus,
      closedAt: row.closedAt?.toISOString() ?? null,
      gross: row.gross ?? '0',
      net: row.net ?? '0',
      employer: row.employer ?? '0',
    }));
  }

  async period(schoolId: string, id: string): Promise<PayrollPeriodDetail> {
    const [period] = await this.periods(schoolId, id);
    if (!period) throw new NotFoundException('Paie introuvable.');
    const [[record], rows, revisions] = await Promise.all([
      this.db
        .select({ withoutContract: payrollPeriods.withoutContract })
        .from(payrollPeriods)
        .where(eq(payrollPeriods.id, id)),
      this.db
        .select({
          id: payslips.id,
          staffId: payslips.staffId,
          number: payslips.number,
          name: payslips.name,
          jobTitle: payslips.jobTitle,
          gross: payslips.gross,
          deductions: payslips.deductions,
          net: payslips.net,
          paid: paidOf,
          warnings: payslips.warnings,
        })
        .from(payslips)
        .where(eq(payslips.periodId, id))
        .orderBy(asc(payslips.name), asc(payslips.number)),
      this.db
        .select({
          at: payrollRevisions.at,
          author: users.name,
          reason: payrollRevisions.reason,
          net: payrollRevisions.net,
        })
        .from(payrollRevisions)
        .leftJoin(users, eq(users.id, payrollRevisions.authorId))
        .where(eq(payrollRevisions.periodId, id))
        .orderBy(desc(payrollRevisions.id)),
    ]);
    return {
      ...period,
      rows,
      withoutContract: record?.withoutContract ?? [],
      revisions: revisions.map((row) => ({ ...row, at: row.at.toISOString() })),
    };
  }

  async payslip(schoolId: string, id: string): Promise<Payslip> {
    const [slip] = await this.payslips(schoolId, eq(payslips.id, id));
    if (!slip) throw new NotFoundException('Bulletin introuvable.');
    const adjustments = await this.db
      .select({
        id: payAdjustments.id,
        label: payAdjustments.label,
        gain: payAdjustments.gain,
        taxable: payAdjustments.taxable,
        amount: payAdjustments.amount,
      })
      .from(payAdjustments)
      .where(
        and(
          eq(payAdjustments.periodId, slip.periodId),
          eq(payAdjustments.staffId, slip.staffId),
        ),
      )
      .orderBy(asc(payAdjustments.position));
    return {
      ...slip,
      adjustments,
      payments: await this.payments.ofPayslip(schoolId, id),
    };
  }

  /** Bulletins définitifs d'une personne, du plus récent au plus ancien. */
  async closedOf(schoolId: string, staffId: string): Promise<Payslip[]> {
    const slips = await this.payslips(schoolId, eq(payslips.staffId, staffId));
    return slips
      .filter((slip) => slip.status === 'Clôturée')
      .sort((a, b) => b.month.localeCompare(a.month));
  }

  /** Bulletins définitifs à imprimer : un seul ou toute la période. Une paie non clôturée n'en a pas. */
  async printable(
    schoolId: string,
    target: { slipId: string } | { periodId: string },
  ): Promise<{ school: string; closedAt: Date; slips: Payslip[] }> {
    const byPeriod = 'periodId' in target;
    const slips = await this.payslips(
      schoolId,
      byPeriod
        ? eq(payslips.periodId, target.periodId)
        : eq(payslips.id, target.slipId),
    );
    const [first] = slips;
    if (!first) throw new NotFoundException('Bulletin introuvable.');
    const [period] = await this.db
      .select({
        closedAt: payrollPeriods.closedAt,
        school: organizations.name,
      })
      .from(payrollPeriods)
      .innerJoin(organizations, eq(organizations.id, payrollPeriods.schoolId))
      .where(eq(payrollPeriods.id, first.periodId));
    if (first.status !== 'Clôturée' || !period?.closedAt)
      throw new ConflictException(
        'Les bulletins s’impriment une fois la paie clôturée.',
      );
    return { school: period.school, closedAt: period.closedAt, slips };
  }

  private async payslips(
    schoolId: string,
    where: ReturnType<typeof eq>,
  ): Promise<Payslip[]> {
    const rows = await this.db
      .select({
        slip: payslips,
        paid: paidOf,
        month: payrollPeriods.month,
        status: payrollPeriods.status,
      })
      .from(payslips)
      .innerJoin(payrollPeriods, eq(payrollPeriods.id, payslips.periodId))
      .where(and(eq(payslips.schoolId, schoolId), where))
      .orderBy(asc(payslips.name), asc(payslips.number));
    return rows.map(
      ({ slip: { schoolId: _s, ...slip }, paid, month, status }) => ({
        ...slip,
        paid,
        month,
        status: status as PayrollStatus,
        adjustments: [],
        payments: [],
      }),
    );
  }
}
