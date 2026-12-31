import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, notInArray, sql } from 'drizzle-orm';
import {
  calculatePay,
  monthBounds,
  plural,
  type PayItem,
  type PayRule,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../accounts/accounts.service.js';
import { getSetting } from '../db/settings.js';
import {
  payAdjustments,
  payrollPeriods,
  payslips,
  staff,
} from '../db/schema.js';
import {
  monthAbsences,
  monthContracts,
  monthHours,
} from './payroll-sources.js';
import { LoanDeductionsService } from './loans/loan-deductions.service.js';
import { PayItemsService } from './pay-items.service.js';

export type PeriodRecord = typeof payrollPeriods.$inferSelect;
const nameOf = (person: { firstName: string; lastName: string }) =>
  `${person.lastName} ${person.firstName}`;

/** Rassemble contrats, heures validées, absences et rubriques d'un mois, puis écrit les bulletins du brouillon. */
@Injectable()
export class PayrollCalculatorService {
  constructor(
    private readonly items: PayItemsService,
    private readonly loans: LoanDeductionsService,
  ) {}

  /** Recalcule toute la période. À appeler dans une transaction qui a verrouillé un brouillon. */
  async calculate(tx: Executor, period: PeriodRecord): Promise<void> {
    const { schoolId, month } = period;
    const { from, to } = monthBounds(month);
    const contracts = await monthContracts(tx, schoolId, from, to);
    const items = await this.items.list(schoolId, tx);
    const adjustments = await tx
      .select()
      .from(payAdjustments)
      .where(eq(payAdjustments.periodId, period.id))
      .orderBy(asc(payAdjustments.position));
    const { dayDivisor } = await getSetting(tx, schoolId, 'payroll');
    const hours = await monthHours(tx, schoolId, from, to);
    const absences = await monthAbsences(tx, schoolId, from, to);

    const loans = await this.loans.renew(tx, period, [...contracts.keys()]);

    const values = [...contracts.values()].map(([current, ...others]) => {
      const { member, contract } = current!;
      const taught = (member.teacherId && hours.get(member.teacherId)) || {
        validated: 0,
        pending: 0,
      };
      const missed = absences.get(member.id) ?? { unpaidLeave: 0, absent: 0 };
      const unpaidDays = missed.unpaidLeave + missed.absent;
      const result = calculatePay({
        baseSalary: contract.baseSalary,
        hourlyRate: contract.hourlyRate,
        minutes: contract.hourlyRate ? taught.validated : 0,
        unpaidDays,
        dayDivisor,
        rules: rulesFor(items, member.id),
        adjustments: [
          ...adjustments.filter((line) => line.staffId === member.id),
          ...(loans.get(member.id) ?? []),
        ],
      });
      const warnings = [
        others.length > 0 &&
          'Plusieurs contrats sur ce mois : seul le plus récent est pris en compte.',
        (contract.startDate > from ||
          (contract.endDate && contract.endDate < to) ||
          (contract.terminatedOn && contract.terminatedOn < to)) &&
          'Contrat commencé ou terminé en cours de mois : le salaire n’est pas réduit, ajustez-le.',
        contract.hourlyRate &&
          !member.teacherId &&
          'Payé à l’heure, mais ce dossier n’est lié à aucun compte enseignant : aucune heure reprise.',
        contract.hourlyRate &&
          taught.pending > 0 &&
          `${plural(taught.pending, 'cours donné non validé', 'cours donnés non validés')} : ces heures ne sont pas payées.`,
        unpaidDays > 0 &&
          contract.baseSalary &&
          !dayDivisor &&
          `${String(unpaidDays).replace('.', ',')} jour(s) d’absence non rémunérée : aucune retenue calculée, le nombre de jours payés par mois n’est pas réglé.`,
        result.net.startsWith('-') &&
          'Le net à payer est négatif : reportez une retenue d’avance ou corrigez un élément.',
      ].filter((warning) => typeof warning === 'string' && !!warning);
      return {
        id: randomUUID(),
        schoolId,
        periodId: period.id,
        staffId: member.id,
        reference: `BP-${month}-${member.number}`,
        number: member.number,
        name: nameOf(member),
        jobTitle: member.jobTitle,
        contractReference: contract.reference,
        contractType: contract.type,
        payMode: contract.payMode,
        warnings: warnings as string[],
        ...result,
      };
    });
    await this.write(tx, period, values);
    const withoutContract = await tx
      .select({
        id: staff.id,
        firstName: staff.firstName,
        lastName: staff.lastName,
      })
      .from(staff)
      .where(and(eq(staff.schoolId, schoolId), isNull(staff.archivedAt)))
      .orderBy(asc(staff.lastName), asc(staff.firstName), asc(staff.number));
    await tx
      .update(payrollPeriods)
      .set({
        withoutContract: withoutContract
          .filter((person) => !contracts.has(person.id))
          .map((person) => ({ id: person.id, name: nameOf(person) })),
      })
      .where(eq(payrollPeriods.id, period.id));
  }

  /** Garde l'identifiant d'un bulletin d'un calcul à l'autre ; retire ceux des personnes qui n'ont plus de contrat. */
  private async write(
    tx: Executor,
    period: PeriodRecord,
    values: (typeof payslips.$inferInsert)[],
  ): Promise<void> {
    await tx.delete(payslips).where(
      and(
        eq(payslips.periodId, period.id),
        values.length
          ? notInArray(
              payslips.staffId,
              values.map((value) => value.staffId),
            )
          : undefined,
      ),
    );
    if (!values.length) return;
    const next = (column: string) => sql.raw(`excluded.${column}`);
    await tx
      .insert(payslips)
      .values(values)
      .onConflictDoUpdate({
        target: [payslips.periodId, payslips.staffId],
        set: {
          reference: next('reference'),
          number: next('number'),
          name: next('name'),
          jobTitle: next('job_title'),
          contractReference: next('contract_reference'),
          contractType: next('contract_type'),
          payMode: next('pay_mode'),
          lines: next('lines'),
          warnings: next('warnings'),
          gross: next('gross'),
          taxableBase: next('taxable_base'),
          deductions: next('deductions'),
          net: next('net'),
          employer: next('employer'),
        },
      });
  }
}

/** Rubriques d'une personne : celles de tous, et celles qui la désignent avec son montant propre. */
function rulesFor(items: PayItem[], staffId: string): PayRule[] {
  return items.flatMap((item) => {
    if (item.everyone) return [item];
    const person = item.people.find((chosen) => chosen.staffId === staffId);
    if (!person) return [];
    return [
      {
        ...item,
        amount:
          item.method === 'Montant'
            ? (person.amount ?? item.amount)
            : item.amount,
      },
    ];
  });
}
