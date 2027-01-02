import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull, max, sql } from 'drizzle-orm';
import {
  formatMoney,
  fromCents,
  receiptNumber,
  toCents,
  todayIso,
  type FeeDiscountInput,
  type FeePaymentInput,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  feePayments,
  fees,
  studentFees,
  studentParents,
  students,
} from '../db/schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { FeeAccountsService } from './fee-accounts.service.js';
import { syncStudentFees } from './sync-student-fees.js';

/** Encaissement de la scolarité. Le compte de l'élève est verrouillé : deux versements simultanés ne dépassent jamais le reste dû. */
@Injectable()
export class FeePaymentsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: FeeAccountsService,
    private readonly notifications: NotificationsService,
  ) {}

  async pay(
    user: AuthUser,
    schoolId: string,
    studentId: string,
    input: FeePaymentInput,
  ): Promise<{ id: string; receipt: string }> {
    const id = randomUUID();
    const { student, rank } = await this.db.transaction(async (tx) => {
      const [student] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, studentId), eq(students.schoolId, schoolId)))
        .for('update');
      if (!student) throw new NotFoundException('Élève introuvable.');
      const { balance } = await this.accounts.statement(
        schoolId,
        studentId,
        tx,
      );
      const left = toCents(balance.left) - toCents(input.amount);
      if (left < 0n)
        throw new ConflictException(
          toCents(balance.left) > 0n
            ? `Il reste ${formatMoney(balance.left)} à payer : le montant ne peut pas être plus élevé.`
            : 'Cet élève n’a plus rien à payer.',
        );
      // Un seul numéro de reçu à la fois dans l'école : la suite reste sans trou ni doublon.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`recu:${schoolId}`}))`,
      );
      const [last] = await tx
        .select({ receipt: max(feePayments.receipt) })
        .from(feePayments)
        .where(eq(feePayments.schoolId, schoolId));
      const rank = (last?.receipt ?? 0) + 1;
      await tx.insert(feePayments).values({
        ...input,
        id,
        schoolId,
        studentId,
        receipt: rank,
        leftAfter: fromCents(left),
        authorId: user.sub,
      });
      return { student, rank };
    });
    const parents = await this.db
      .select({ userId: studentParents.parentUserId })
      .from(studentParents)
      .where(eq(studentParents.studentId, studentId));
    await this.notifications.notify(
      parents.map((parent) => parent.userId),
      {
        kind: 'fee_paid',
        params: {
          firstName: student.firstName,
          amount: formatMoney(input.amount),
        },
        target: `/scolarite?kid=${studentId}`,
        dedupe: `scolarite:${id}`,
      },
    );
    return { id, receipt: receiptNumber(rank) };
  }

  async cancel(
    user: AuthUser,
    schoolId: string,
    id: string,
    reason: string,
  ): Promise<void> {
    const [row] = await this.db
      .update(feePayments)
      .set({
        cancelledAt: new Date(),
        cancelledBy: user.sub,
        cancelReason: reason,
      })
      .where(
        and(
          eq(feePayments.id, id),
          eq(feePayments.schoolId, schoolId),
          isNull(feePayments.cancelledAt),
        ),
      )
      .returning({ id: feePayments.id });
    if (!row)
      throw new NotFoundException('Encaissement introuvable ou déjà annulé.');
  }

  async discount(
    schoolId: string,
    studentId: string,
    { feeId, amount, reason }: FeeDiscountInput,
  ): Promise<void> {
    await syncStudentFees(this.db, schoolId);
    const [fee] = await this.db
      .select({ amount: fees.amount })
      .from(studentFees)
      .innerJoin(fees, eq(fees.id, studentFees.feeId))
      .where(
        and(
          eq(studentFees.schoolId, schoolId),
          eq(studentFees.studentId, studentId),
          eq(studentFees.feeId, feeId),
        ),
      );
    if (!fee)
      throw new NotFoundException('Ce frais ne concerne pas cet élève.');
    if (toCents(amount) > toCents(fee.amount))
      throw new ConflictException(
        `La réduction ne peut pas dépasser ${formatMoney(fee.amount)}.`,
      );
    await this.db
      .update(studentFees)
      .set({
        discount: amount,
        discountReason: toCents(amount) ? reason : '',
      })
      .where(
        and(
          eq(studentFees.schoolId, schoolId),
          eq(studentFees.studentId, studentId),
          eq(studentFees.feeId, feeId),
        ),
      );
  }

  /** Rappelle aux parents, dans l'application, les sommes en retard ; une fois par jour et par élève. */
  async remind(
    schoolId: string,
    studentIds: string[],
  ): Promise<{ reminded: number; unreachable: number }> {
    const late = await this.accounts.late(schoolId, studentIds);
    for (const row of late)
      await this.notifications.notify(row.parents, {
        kind: 'fee_reminder',
        params: {
          firstName: row.firstName,
          amount: formatMoney(row.overdue),
        },
        target: `/scolarite?kid=${row.studentId}`,
        dedupe: `relance:${row.studentId}:${todayIso()}`,
      });
    const reminded = late.filter((row) => row.parents.length).length;
    return { reminded, unreachable: late.length - reminded };
  }
}
