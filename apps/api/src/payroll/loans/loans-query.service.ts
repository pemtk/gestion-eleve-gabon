import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  fromCents,
  loanSchedule,
  nextMonth,
  sumMoney,
  toCents,
  todayIso,
  type LoanDetail,
  type LoanKind,
  type LoanRepayment,
  type LoanStatus,
  type LoanSummary,
} from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import {
  loanRepayments,
  payrollPeriods,
  staff,
  staffLoans,
  users,
} from '../../db/schema.js';

type Row = {
  loan: typeof staffLoans.$inferSelect;
  firstName: string;
  lastName: string;
};

/** Lecture des avances et prêts : soldes et échéancier sont toujours recalculés, jamais stockés. */
@Injectable()
export class LoansQueryService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(schoolId: string): Promise<LoanSummary[]> {
    const rows = await this.db
      .select({
        loan: staffLoans,
        firstName: staff.firstName,
        lastName: staff.lastName,
      })
      .from(staffLoans)
      .innerJoin(staff, eq(staff.id, staffLoans.staffId))
      .where(eq(staffLoans.schoolId, schoolId))
      .orderBy(desc(staffLoans.requestedAt), desc(staffLoans.id));
    const repayments = await this.repayments(rows.map((row) => row.loan.id));
    return rows.map((row) => summary(row, repayments.get(row.loan.id) ?? []));
  }

  async detail(schoolId: string, id: string): Promise<LoanDetail> {
    const requester = alias(users, 'requester');
    const decider = alias(users, 'decider');
    const [row] = await this.db
      .select({
        loan: staffLoans,
        firstName: staff.firstName,
        lastName: staff.lastName,
        requestedBy: requester.name,
        decidedBy: decider.name,
      })
      .from(staffLoans)
      .innerJoin(staff, eq(staff.id, staffLoans.staffId))
      .leftJoin(requester, eq(requester.id, staffLoans.requestedBy))
      .leftJoin(decider, eq(decider.id, staffLoans.decidedBy))
      .where(and(eq(staffLoans.id, id), eq(staffLoans.schoolId, schoolId)));
    if (!row) throw new NotFoundException('Avance ou prêt introuvable.');
    const { loan } = row;
    const repayments = (await this.repayments([id])).get(id) ?? [];
    const open = loan.status === 'Accordé' || loan.status === 'Versé';
    // Les échéances suivent la dernière retenue ; un mois passé sans paie préparée n'est plus proposé.
    const lastMonth = repayments
      .flatMap((line) => line.month ?? [])
      .sort()
      .at(-1);
    const thisMonth = todayIso().slice(0, 7);
    const after = lastMonth ? nextMonth(lastMonth) : thisMonth;
    const planned = sumMoney(
      repayments.filter((line) => !line.cancelledAt).map((line) => line.amount),
    );
    return {
      ...summary(row, repayments),
      requestedBy: row.requestedBy,
      decidedBy: row.decidedBy,
      decisionNote: loan.decisionNote,
      disbursement: loan.paidOn
        ? {
            paidOn: loan.paidOn,
            method: loan.method,
            account: loan.account,
            reference: loan.reference,
          }
        : null,
      repayments,
      schedule: open
        ? loanSchedule(
            loan,
            after > thisMonth ? after : thisMonth,
            fromCents(toCents(loan.total) - toCents(planned)),
          )
        : [],
    };
  }

  private async repayments(
    loanIds: string[],
  ): Promise<Map<string, LoanRepayment[]>> {
    const byLoan = new Map<string, LoanRepayment[]>();
    if (!loanIds.length) return byLoan;
    const rows = await this.db
      .select({
        line: loanRepayments,
        month: payrollPeriods.month,
        status: payrollPeriods.status,
      })
      .from(loanRepayments)
      .leftJoin(payrollPeriods, eq(payrollPeriods.id, loanRepayments.periodId))
      .where(inArray(loanRepayments.loanId, loanIds))
      .orderBy(asc(loanRepayments.createdAt), asc(loanRepayments.id));
    for (const { line, month, status } of rows)
      byLoan.set(line.loanId, [
        ...(byLoan.get(line.loanId) ?? []),
        {
          id: line.id,
          amount: line.amount,
          month,
          settled: !line.periodId || status === 'Clôturée',
          payment: line.paidOn
            ? {
                paidOn: line.paidOn,
                method: line.method,
                account: line.account,
                reference: line.reference,
              }
            : null,
          cancelledAt: line.cancelledAt?.toISOString() ?? null,
          cancelReason: line.cancelReason,
        },
      ]);
    return byLoan;
  }
}

function summary(
  { loan, firstName, lastName }: Row,
  repayments: LoanRepayment[],
): LoanSummary {
  const repaid = sumMoney(
    repayments
      .filter((line) => line.settled && !line.cancelledAt)
      .map((line) => line.amount),
  );
  const left = toCents(loan.total) - toCents(repaid);
  return {
    id: loan.id,
    staffId: loan.staffId,
    staffName: `${lastName} ${firstName}`,
    kind: loan.kind as LoanKind,
    status:
      loan.status === 'Versé' && left <= 0n
        ? 'Soldé'
        : (loan.status as LoanStatus),
    reason: loan.reason,
    amount: loan.amount,
    rate: loan.rate,
    total: loan.total,
    months: loan.months,
    monthly: loan.monthly,
    startMonth: loan.startMonth,
    repaid,
    remaining: fromCents(left),
    requestedAt: loan.requestedAt.toISOString(),
  };
}
