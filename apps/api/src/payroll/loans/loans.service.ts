import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  formatMoney,
  fromCents,
  loanTerms,
  sumMoney,
  toCents,
  type LoanApproval,
  type LoanRequest,
  type LoanStatus,
  type PaymentDetails,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../../accounts/accounts.service.js';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { loanRepayments, staff, staffLoans } from '../../db/schema.js';

type LoanRecord = typeof staffLoans.$inferSelect;

/** Vie d'une avance ou d'un prêt : demande, accord, versement, report et remboursement direct. */
@Injectable()
export class LoansService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async request(
    user: AuthUser,
    schoolId: string,
    input: LoanRequest,
  ): Promise<{ id: string }> {
    const [member] = await this.db
      .select({ id: staff.id })
      .from(staff)
      .where(
        and(
          eq(staff.id, input.staffId),
          eq(staff.schoolId, schoolId),
          isNull(staff.archivedAt),
        ),
      );
    if (!member) throw new NotFoundException('Personne introuvable.');
    const id = randomUUID();
    await this.db.insert(staffLoans).values({
      ...input,
      ...loanTerms(input.amount, '0', input.months),
      id,
      schoolId,
      requestedBy: user.sub,
    });
    return { id };
  }

  /** Accorde la demande aux conditions retenues, qui peuvent différer de celles demandées. */
  approve(
    user: AuthUser,
    schoolId: string,
    id: string,
    input: LoanApproval,
  ): Promise<void> {
    return this.step(schoolId, id, ['Demandé'], (tx) =>
      this.set(tx, id, {
        ...input,
        ...loanTerms(input.amount, input.rate, input.months),
        status: 'Accordé',
        decidedBy: user.sub,
      }),
    );
  }

  refuse(
    user: AuthUser,
    schoolId: string,
    id: string,
    reason: string,
  ): Promise<void> {
    return this.step(schoolId, id, ['Demandé'], (tx) =>
      this.set(tx, id, {
        status: 'Refusé',
        decidedBy: user.sub,
        decisionNote: reason,
      }),
    );
  }

  disburse(
    user: AuthUser,
    schoolId: string,
    id: string,
    details: PaymentDetails,
  ): Promise<void> {
    return this.step(schoolId, id, ['Accordé'], (tx) =>
      this.set(tx, id, { ...details, status: 'Versé', disbursedBy: user.sub }),
    );
  }

  /** Annule tant que rien n'est remboursé : au-delà, l'historique des retenues doit rester juste. */
  cancel(
    user: AuthUser,
    schoolId: string,
    id: string,
    reason: string,
  ): Promise<void> {
    return this.step(
      schoolId,
      id,
      ['Demandé', 'Accordé', 'Versé'],
      async (tx) => {
        if ((await this.active(tx, id)).length)
          throw new ConflictException(
            'Des remboursements sont enregistrés ou prévus sur une paie : cette ligne ne peut plus être annulée.',
          );
        await this.set(tx, id, {
          status: 'Annulé',
          decidedBy: user.sub,
          decisionNote: reason,
        });
      },
    );
  }

  /** Reporte la retenue d'un mois (ou rétablit ce mois) : la durée s'allonge d'autant. */
  defer(
    schoolId: string,
    id: string,
    month: string,
    deferred: boolean,
  ): Promise<void> {
    return this.step(schoolId, id, ['Accordé', 'Versé'], async (tx, loan) => {
      const others = loan.deferredMonths.filter((other) => other !== month);
      if (deferred && others.length >= 60)
        throw new ConflictException('Trop de mois reportés.');
      await this.set(tx, id, {
        deferredMonths: deferred ? [...others, month].sort() : others,
      });
    });
  }

  repay(
    user: AuthUser,
    schoolId: string,
    id: string,
    amount: string,
    details: PaymentDetails,
  ): Promise<{ id: string }> {
    return this.step(schoolId, id, ['Versé'], async (tx, loan) => {
      const done = sumMoney(
        (await this.active(tx, id)).map((row) => row.amount),
      );
      const left = fromCents(toCents(loan.total) - toCents(done));
      if (toCents(amount) > toCents(left))
        throw new ConflictException(
          `Il reste ${formatMoney(left)} à rembourser, retenues déjà prévues sur une paie déduites.`,
        );
      const repaymentId = randomUUID();
      await tx.insert(loanRepayments).values({
        ...details,
        id: repaymentId,
        schoolId,
        loanId: id,
        amount,
        authorId: user.sub,
      });
      return { id: repaymentId };
    });
  }

  /** Annule un remboursement direct. Une retenue de paie se corrige sur la paie elle-même. */
  async cancelRepayment(
    user: AuthUser,
    schoolId: string,
    id: string,
    reason: string,
  ): Promise<void> {
    const [row] = await this.db
      .update(loanRepayments)
      .set({
        cancelledAt: new Date(),
        cancelledBy: user.sub,
        cancelReason: reason,
      })
      .where(
        and(
          eq(loanRepayments.id, id),
          eq(loanRepayments.schoolId, schoolId),
          isNull(loanRepayments.periodId),
          isNull(loanRepayments.cancelledAt),
        ),
      )
      .returning({ id: loanRepayments.id });
    if (!row)
      throw new NotFoundException('Remboursement introuvable ou déjà annulé.');
  }

  private step<T>(
    schoolId: string,
    id: string,
    allowed: LoanStatus[],
    change: (tx: Executor, loan: LoanRecord) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      const [loan] = await tx
        .select()
        .from(staffLoans)
        .where(and(eq(staffLoans.id, id), eq(staffLoans.schoolId, schoolId)))
        .for('update');
      if (!loan) throw new NotFoundException('Avance ou prêt introuvable.');
      if (!allowed.includes(loan.status as LoanStatus))
        throw new ConflictException(
          `Action impossible : statut « ${loan.status} ».`,
        );
      return change(tx, loan);
    });
  }

  private active(tx: Executor, loanId: string) {
    return tx
      .select({ amount: loanRepayments.amount })
      .from(loanRepayments)
      .where(
        and(
          eq(loanRepayments.loanId, loanId),
          isNull(loanRepayments.cancelledAt),
        ),
      );
  }

  private async set(
    tx: Executor,
    id: string,
    values: Partial<LoanRecord>,
  ): Promise<void> {
    await tx.update(staffLoans).set(values).where(eq(staffLoans.id, id));
  }
}
