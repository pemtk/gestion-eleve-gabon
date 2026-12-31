import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import {
  fromCents,
  loanDeduction,
  longDate,
  sumMoney,
  toCents,
  type PayAdjustmentInput,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../../accounts/accounts.service.js';
import {
  loanRepayments,
  staffLoans,
  type payrollPeriods,
} from '../../db/schema.js';

/** Retenues d'avances et de prêts sur une paie en brouillon : réécrites à chaque calcul. */
@Injectable()
export class LoanDeductionsService {
  /** À appeler dans la transaction qui a verrouillé la période. Les prêts sont verrouillés dans un ordre stable. */
  async renew(
    tx: Executor,
    period: typeof payrollPeriods.$inferSelect,
    staffIds: string[],
  ): Promise<Map<string, PayAdjustmentInput[]>> {
    const lines = new Map<string, PayAdjustmentInput[]>();
    const loans = await tx
      .select()
      .from(staffLoans)
      .where(
        and(
          eq(staffLoans.schoolId, period.schoolId),
          eq(staffLoans.status, 'Versé'),
        ),
      )
      .orderBy(asc(staffLoans.id))
      .for('update');
    await tx
      .delete(loanRepayments)
      .where(eq(loanRepayments.periodId, period.id));
    const active = loans.filter((loan) => staffIds.includes(loan.staffId));
    if (!active.length) return lines;
    const repaid = await tx
      .select({ loanId: loanRepayments.loanId, amount: loanRepayments.amount })
      .from(loanRepayments)
      .where(
        and(
          inArray(
            loanRepayments.loanId,
            active.map((loan) => loan.id),
          ),
          isNull(loanRepayments.cancelledAt),
        ),
      );
    for (const loan of active) {
      const done = sumMoney(
        repaid.filter((row) => row.loanId === loan.id).map((row) => row.amount),
      );
      const amount = loanDeduction(
        loan,
        period.month,
        fromCents(toCents(loan.total) - toCents(done)),
      );
      if (toCents(amount) <= 0n) continue;
      await tx.insert(loanRepayments).values({
        id: randomUUID(),
        schoolId: period.schoolId,
        loanId: loan.id,
        periodId: period.id,
        amount,
      });
      const label = `${loan.kind} du ${longDate(new Date(`${loan.paidOn}T12:00:00`))}`;
      lines.set(loan.staffId, [
        ...(lines.get(loan.staffId) ?? []),
        { label, gain: false, taxable: false, amount },
      ]);
    }
    return lines;
  }
}
