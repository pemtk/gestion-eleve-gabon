import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, between, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import {
  formatMoney,
  fromCents,
  monthBounds,
  sumMoney,
  toCents,
  type GroupPaymentInput,
  type PaymentDetails,
  type SalaryPayment,
  type SalaryPaymentInput,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../../accounts/accounts.service.js';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import {
  payrollPeriods,
  payslips,
  salaryPayments,
  staff,
  users,
} from '../../db/schema.js';
import { FilesService } from '../../files/files.service.js';

/** Versements des salaires. La période est verrouillée : deux paiements simultanés ne dépassent jamais le net dû. */
@Injectable()
export class SalaryPaymentsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly files: FilesService,
  ) {}

  async pay(
    user: AuthUser,
    schoolId: string,
    slipId: string,
    input: SalaryPaymentInput,
  ): Promise<{ id: string }> {
    const { amount, fileId, ...details } = input;
    return this.db.transaction(async (tx) => {
      const [slip] = await tx
        .select({ periodId: payslips.periodId })
        .from(payslips)
        .where(and(eq(payslips.id, slipId), eq(payslips.schoolId, schoolId)));
      if (!slip) throw new NotFoundException('Bulletin introuvable.');
      const [due] = await this.lockDue(tx, schoolId, slip.periodId, [slipId]);
      if (toCents(amount) > due!.left)
        throw new ConflictException(
          `Le reste à payer de ${due!.name} est de ${formatMoney(fromCents(due!.left))}.`,
        );
      const id = randomUUID();
      if (fileId)
        await this.files.attach(
          tx,
          user,
          fileId,
          'staff',
          'salary-payment',
          id,
          schoolId,
        );
      await tx.insert(salaryPayments).values({
        ...this.values(user, schoolId, due!, details),
        id,
        amount,
        fileId,
      });
      return { id };
    });
  }

  /** Verse à chaque personne choisie ce qui lui reste dû ; celles déjà payées sont refusées plutôt qu'ignorées. */
  async payGroup(
    user: AuthUser,
    schoolId: string,
    periodId: string,
    { slipIds, ...details }: GroupPaymentInput,
  ): Promise<{ count: number; amount: string }> {
    return this.db.transaction(async (tx) => {
      const dues = await this.lockDue(tx, schoolId, periodId, [
        ...new Set(slipIds),
      ]);
      const settled = dues.filter((due) => due.left <= 0n);
      if (settled.length)
        throw new ConflictException(
          `Déjà payé : ${settled.map((due) => due.name).join(', ')}.`,
        );
      const rows = dues.map((due) => ({
        ...this.values(user, schoolId, due, details),
        id: randomUUID(),
        amount: fromCents(due.left),
      }));
      await tx.insert(salaryPayments).values(rows);
      return {
        count: rows.length,
        amount: sumMoney(rows.map((row) => row.amount)),
      };
    });
  }

  async cancel(
    user: AuthUser,
    schoolId: string,
    id: string,
    reason: string,
  ): Promise<void> {
    const [row] = await this.db
      .update(salaryPayments)
      .set({
        cancelledAt: new Date(),
        cancelledBy: user.sub,
        cancelReason: reason,
      })
      .where(
        and(
          eq(salaryPayments.id, id),
          eq(salaryPayments.schoolId, schoolId),
          isNull(salaryPayments.cancelledAt),
        ),
      )
      .returning({ id: salaryPayments.id });
    if (!row)
      throw new NotFoundException('Paiement introuvable ou déjà annulé.');
  }

  /** Journal des versements d'un mois civil, annulations comprises. */
  journal(schoolId: string, month: string): Promise<SalaryPayment[]> {
    const { from, to } = monthBounds(month);
    return this.list(schoolId, between(salaryPayments.paidOn, from, to));
  }

  ofPayslip(schoolId: string, slipId: string): Promise<SalaryPayment[]> {
    return this.list(schoolId, eq(salaryPayments.payslipId, slipId));
  }

  private async list(schoolId: string, where: SQL): Promise<SalaryPayment[]> {
    const rows = await this.db
      .select({
        payment: salaryPayments,
        firstName: staff.firstName,
        lastName: staff.lastName,
        month: payrollPeriods.month,
        author: users.name,
      })
      .from(salaryPayments)
      .innerJoin(staff, eq(staff.id, salaryPayments.staffId))
      .innerJoin(payrollPeriods, eq(payrollPeriods.id, salaryPayments.periodId))
      .leftJoin(users, eq(users.id, salaryPayments.authorId))
      .where(and(eq(salaryPayments.schoolId, schoolId), where))
      .orderBy(
        desc(salaryPayments.paidOn),
        desc(salaryPayments.createdAt),
        desc(salaryPayments.id),
      );
    return rows.map(({ payment, firstName, lastName, month, author }) => ({
      id: payment.id,
      slipId: payment.payslipId,
      staffName: `${lastName} ${firstName}`,
      month,
      amount: payment.amount,
      paidOn: payment.paidOn,
      method: payment.method,
      account: payment.account,
      reference: payment.reference,
      fileId: payment.fileId,
      author,
      createdAt: payment.createdAt.toISOString(),
      cancelledAt: payment.cancelledAt?.toISOString() ?? null,
      cancelReason: payment.cancelReason,
    }));
  }

  private values(
    user: AuthUser,
    schoolId: string,
    due: { id: string; staffId: string; periodId: string },
    details: PaymentDetails,
  ) {
    return {
      ...details,
      schoolId,
      periodId: due.periodId,
      payslipId: due.id,
      staffId: due.staffId,
      authorId: user.sub,
    };
  }

  /** Verrouille la paie, exige qu'elle soit clôturée, et renvoie ce qui reste dû sur chaque bulletin demandé. */
  private async lockDue(
    tx: Executor,
    schoolId: string,
    periodId: string,
    slipIds: string[],
  ) {
    const [period] = await tx
      .select({ status: payrollPeriods.status })
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.id, periodId),
          eq(payrollPeriods.schoolId, schoolId),
        ),
      )
      .for('update');
    if (!period) throw new NotFoundException('Paie introuvable.');
    if (period.status !== 'Clôturée')
      throw new ConflictException(
        'Les salaires se paient une fois la paie clôturée.',
      );
    const slips = await tx
      .select({
        id: payslips.id,
        periodId: payslips.periodId,
        staffId: payslips.staffId,
        name: payslips.name,
        net: payslips.net,
      })
      .from(payslips)
      .where(
        and(eq(payslips.periodId, periodId), inArray(payslips.id, slipIds)),
      );
    if (slips.length !== slipIds.length)
      throw new NotFoundException('Bulletin introuvable.');
    const paid = await tx
      .select({
        slipId: salaryPayments.payslipId,
        amount: salaryPayments.amount,
      })
      .from(salaryPayments)
      .where(
        and(
          inArray(salaryPayments.payslipId, slipIds),
          isNull(salaryPayments.cancelledAt),
        ),
      );
    return slips.map((slip) => ({
      ...slip,
      left:
        toCents(slip.net) -
        toCents(
          sumMoney(
            paid
              .filter((row) => row.slipId === slip.id)
              .map((row) => row.amount),
          ),
        ),
    }));
  }
}
