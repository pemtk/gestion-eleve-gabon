import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  between,
  count,
  eq,
  inArray,
  isNull,
  sql,
  sum,
} from 'drizzle-orm';
import { monthLabel, sumMoney } from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import {
  payrollPeriods,
  payslips,
  salaryPayments,
  staff,
} from '../../db/schema.js';
import { LoansQueryService } from '../../payroll/loans/loans-query.service.js';
import {
  columnsOf,
  fullName,
  inReport,
  totalsOf,
  type ReportContext,
  type ReportTable,
} from './report-context.js';

/** Versements non annulés d'un bulletin. */
const paid = sql<string>`(select coalesce(sum(p.amount), 0) from salary_payments p where p.payslip_id = payslips.id and p.cancelled_at is null)`;

/** Rapports sur l'argent : à n'appeler que d'une route qui trace la lecture. */
@Injectable()
export class PayReportsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly loanQuery: LoansQueryService,
  ) {}

  /** Bulletins qui comptent : ceux des paies figées de la période. */
  private counted(context: ReportContext) {
    return and(
      inReport(context),
      inArray(payrollPeriods.status, ['Validée', 'Clôturée']),
      between(payrollPeriods.month, context.filter.from, context.filter.to),
    );
  }

  async payroll(context: ReportContext): Promise<ReportTable> {
    const rows = await this.db
      .select({
        month: payrollPeriods.month,
        status: payrollPeriods.status,
        slips: count(),
        gross: sum(payslips.gross),
        net: sum(payslips.net),
        employer: sum(payslips.employer),
      })
      .from(payslips)
      .innerJoin(payrollPeriods, eq(payrollPeriods.id, payslips.periodId))
      .innerJoin(staff, eq(staff.id, payslips.staffId))
      .where(this.counted(context))
      .groupBy(payrollPeriods.month, payrollPeriods.status)
      .orderBy(asc(payrollPeriods.month));
    const columns = columnsOf(
      ['Mois', 'text'],
      ['État', 'text'],
      ['Bulletins', 'number'],
      ['Brut', 'money'],
      ['Net à payer', 'money'],
      ['Cotisations de l’école', 'money'],
      ['Coût total', 'money'],
    );
    const values = rows.map((row) => {
      const [gross, employer] = [row.gross ?? '0', row.employer ?? '0'];
      return [
        monthLabel(row.month),
        row.status,
        row.slips,
        gross,
        row.net ?? '0',
        employer,
        sumMoney([gross, employer]),
      ];
    });
    return {
      columns,
      rows: values,
      totals: totalsOf(columns, values, [2, 3, 4, 5, 6]),
    };
  }

  async history(context: ReportContext): Promise<ReportTable> {
    const rows = await this.db
      .select({
        name: payslips.name,
        number: payslips.number,
        jobTitle: payslips.jobTitle,
        month: payrollPeriods.month,
        gross: payslips.gross,
        net: payslips.net,
        paid,
      })
      .from(payslips)
      .innerJoin(payrollPeriods, eq(payrollPeriods.id, payslips.periodId))
      .innerJoin(staff, eq(staff.id, payslips.staffId))
      .where(this.counted(context))
      .orderBy(
        asc(payslips.name),
        asc(payslips.number),
        asc(payrollPeriods.month),
      );
    const columns = columnsOf(
      ['Matricule', 'text'],
      ['Nom', 'text'],
      ['Fonction', 'text'],
      ['Mois', 'text'],
      ['Brut', 'money'],
      ['Net à payer', 'money'],
      ['Déjà versé', 'money'],
    );
    const values = rows.map((row) => [
      row.number,
      row.name,
      row.jobTitle,
      monthLabel(row.month),
      row.gross,
      row.net,
      row.paid,
    ]);
    return {
      columns,
      rows: values,
      totals: totalsOf(columns, values, [4, 5, 6]),
    };
  }

  async payments(context: ReportContext): Promise<ReportTable> {
    const rows = await this.db
      .select({
        payment: salaryPayments,
        member: staff,
        month: payrollPeriods.month,
      })
      .from(salaryPayments)
      .innerJoin(staff, eq(staff.id, salaryPayments.staffId))
      .innerJoin(payrollPeriods, eq(payrollPeriods.id, salaryPayments.periodId))
      .where(
        and(
          inReport(context),
          isNull(salaryPayments.cancelledAt),
          between(salaryPayments.paidOn, context.from, context.to),
        ),
      )
      .orderBy(asc(salaryPayments.paidOn), asc(staff.lastName));
    const columns = columnsOf(
      ['Date', 'date'],
      ['Nom', 'text'],
      ['Paie de', 'text'],
      ['Mode', 'text'],
      ['Compte', 'text'],
      ['Référence', 'text'],
      ['Montant', 'money'],
    );
    const values = rows.map(({ payment, member, month }) => [
      payment.paidOn,
      fullName(member),
      monthLabel(month),
      payment.method,
      payment.account || null,
      payment.reference || null,
      payment.amount,
    ]);
    return { columns, rows: values, totals: totalsOf(columns, values, [6]) };
  }

  async loans(context: ReportContext): Promise<ReportTable> {
    const [loans, people] = await Promise.all([
      this.loanQuery.list(context.scope.schoolId),
      this.db.select({ id: staff.id }).from(staff).where(inReport(context)),
    ]);
    const kept = new Set(people.map((person) => person.id));
    const columns = columnsOf(
      ['Nom', 'text'],
      ['Type', 'text'],
      ['État', 'text'],
      ['Montant versé', 'money'],
      ['À rembourser', 'money'],
      ['Déjà remboursé', 'money'],
      ['Reste', 'money'],
    );
    const values = loans
      .filter(
        (loan) =>
          kept.has(loan.staffId) &&
          (loan.status === 'Versé' || loan.status === 'Soldé'),
      )
      .sort((a, b) => a.staffName.localeCompare(b.staffName, 'fr'))
      .map((loan) => [
        loan.staffName,
        loan.kind,
        loan.status,
        loan.amount,
        loan.total,
        loan.repaid,
        loan.remaining,
      ]);
    return {
      columns,
      rows: values,
      totals: totalsOf(columns, values, [3, 4, 5, 6]),
    };
  }
}
