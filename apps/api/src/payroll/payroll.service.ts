import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  sumMoney,
  todayIso,
  type PayAdjustmentInput,
  type PayrollStatus,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../accounts/accounts.service.js';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isUniqueViolation } from '../db/errors.js';
import {
  payAdjustments,
  payrollPeriods,
  payrollRevisions,
  payslips,
  salaryPayments,
} from '../db/schema.js';
import {
  PayrollCalculatorService,
  type PeriodRecord,
} from './payroll-calculator.service.js';

/** Vie d'une paie : brouillon, validation, clôture et réouverture motivée. La période est verrouillée à chaque étape. */
@Injectable()
export class PayrollService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly calculator: PayrollCalculatorService,
  ) {}

  async create(
    user: AuthUser,
    schoolId: string,
    month: string,
  ): Promise<{ id: string }> {
    if (month > todayIso().slice(0, 7))
      throw new ConflictException(
        'On ne prépare pas la paie d’un mois à venir.',
      );
    try {
      return await this.db.transaction(async (tx) => {
        const [period] = await tx
          .insert(payrollPeriods)
          .values({ id: randomUUID(), schoolId, month, createdBy: user.sub })
          .returning();
        await this.calculator.calculate(tx, period!);
        return { id: period!.id };
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('La paie de ce mois existe déjà.');
      throw e;
    }
  }

  calculate(schoolId: string, id: string): Promise<void> {
    return this.step(schoolId, id, ['Brouillon'], (tx, period) =>
      this.calculator.calculate(tx, period),
    );
  }

  /** Fige les montants. Un net négatif bloque : il faut d'abord corriger le bulletin. */
  validate(user: AuthUser, schoolId: string, id: string): Promise<void> {
    return this.step(schoolId, id, ['Brouillon'], async (tx) => {
      const slips = await this.slips(tx, id);
      if (!slips.length)
        throw new ConflictException('Cette paie ne contient aucun bulletin.');
      const negative = slips.filter((slip) => slip.net.startsWith('-'));
      if (negative.length)
        throw new ConflictException(
          `Net à payer négatif : ${negative.map((slip) => slip.name).join(', ')}.`,
        );
      await this.set(tx, id, { status: 'Validée', validatedBy: user.sub });
    });
  }

  /** Revient au brouillon avant la clôture. */
  unvalidate(schoolId: string, id: string): Promise<void> {
    return this.step(schoolId, id, ['Validée'], (tx) =>
      this.set(tx, id, { status: 'Brouillon', validatedBy: null }),
    );
  }

  close(user: AuthUser, schoolId: string, id: string): Promise<void> {
    return this.step(schoolId, id, ['Validée'], (tx) =>
      this.set(tx, id, {
        status: 'Clôturée',
        closedBy: user.sub,
        closedAt: new Date(),
      }),
    );
  }

  /** Rouvre une paie clôturée dont aucun salaire n'est payé : ses bulletins sont d'abord copiés, avec le motif et l'auteur. */
  reopen(
    user: AuthUser,
    schoolId: string,
    id: string,
    reason: string,
  ): Promise<void> {
    return this.step(schoolId, id, ['Clôturée'], async (tx) => {
      const [paid] = await tx
        .select({ id: salaryPayments.id })
        .from(salaryPayments)
        .where(
          and(
            eq(salaryPayments.periodId, id),
            isNull(salaryPayments.cancelledAt),
          ),
        )
        .limit(1);
      if (paid)
        throw new ConflictException(
          'Des salaires de ce mois sont déjà payés. Corrigez l’écart sur la paie suivante, ou annulez d’abord ces paiements.',
        );
      const slips = await this.slips(tx, id);
      await tx.insert(payrollRevisions).values({
        schoolId,
        periodId: id,
        reason,
        net: sumMoney(slips.map((slip) => slip.net)),
        payslips: slips,
        authorId: user.sub,
      });
      await this.set(tx, id, {
        status: 'Brouillon',
        validatedBy: null,
        closedBy: null,
        closedAt: null,
      });
    });
  }

  async addAdjustment(
    user: AuthUser,
    schoolId: string,
    slipId: string,
    input: PayAdjustmentInput,
  ): Promise<{ id: string }> {
    const id = randomUUID();
    const slip = await this.slip(schoolId, slipId);
    await this.step(
      schoolId,
      slip.periodId,
      ['Brouillon'],
      async (tx, period) => {
        await tx.insert(payAdjustments).values({
          ...input,
          id,
          schoolId,
          periodId: period.id,
          staffId: slip.staffId,
          authorId: user.sub,
        });
        await this.calculator.calculate(tx, period);
      },
    );
    return { id };
  }

  async removeAdjustment(schoolId: string, id: string): Promise<void> {
    const where = and(
      eq(payAdjustments.id, id),
      eq(payAdjustments.schoolId, schoolId),
    );
    const [line] = await this.db.select().from(payAdjustments).where(where);
    if (!line) throw new NotFoundException('Élément introuvable.');
    await this.step(
      schoolId,
      line.periodId,
      ['Brouillon'],
      async (tx, period) => {
        await tx.delete(payAdjustments).where(where);
        await this.calculator.calculate(tx, period);
      },
    );
  }

  private async step(
    schoolId: string,
    id: string,
    allowed: PayrollStatus[],
    change: (tx: Executor, period: PeriodRecord) => Promise<void>,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [period] = await tx
        .select()
        .from(payrollPeriods)
        .where(
          and(eq(payrollPeriods.id, id), eq(payrollPeriods.schoolId, schoolId)),
        )
        .for('update');
      if (!period) throw new NotFoundException('Paie introuvable.');
      if (!allowed.includes(period.status as PayrollStatus))
        throw new ConflictException(
          `Action impossible : cette paie est au statut « ${period.status} ».`,
        );
      await change(tx, period);
    });
  }

  private async slip(schoolId: string, id: string) {
    const [slip] = await this.db
      .select()
      .from(payslips)
      .where(and(eq(payslips.id, id), eq(payslips.schoolId, schoolId)));
    if (!slip) throw new NotFoundException('Bulletin introuvable.');
    return slip;
  }

  private slips(tx: Executor, periodId: string) {
    return tx.select().from(payslips).where(eq(payslips.periodId, periodId));
  }

  private async set(tx: Executor, id: string, values: Partial<PeriodRecord>) {
    await tx
      .update(payrollPeriods)
      .set(values)
      .where(eq(payrollPeriods.id, id));
  }
}
