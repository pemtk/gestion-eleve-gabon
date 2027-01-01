import { z } from 'zod';
import { monthSchema } from './attendance.js';
import { fromCents, toCents, toFranc } from './payroll-calc.js';
import { moneySchema, paymentDetailsSchema, type PaymentDetails } from './salary-payments.js';

/** Avances et prêts au personnel, remboursés par retenue sur la paie ou directement. */
export const LOAN_KINDS = ['Avance', 'Prêt'] as const;
export type LoanKind = (typeof LOAN_KINDS)[number];
export const LOAN_STATUSES = ['Demandé', 'Accordé', 'Versé', 'Soldé', 'Refusé', 'Annulé'] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

const terms = {
  amount: moneySchema,
  /** Nombre de mensualités. */
  months: z.number().int().min(1, 'Indiquez au moins une mensualité.').max(120),
  /** Première paie sur laquelle retenir. */
  startMonth: monthSchema,
};
export const loanRequestSchema = z.object({
  staffId: z.string().min(1, 'Choisissez la personne.'),
  kind: z.enum(LOAN_KINDS),
  reason: z.string().trim().min(1, 'Indiquez le motif.').max(300),
  ...terms,
});
export type LoanRequest = z.infer<typeof loanRequestSchema>;
export const loanApprovalSchema = z.object({
  ...terms,
  /** Intérêt total en % du montant accordé ; 0 par défaut, jamais supposé. */
  rate: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, 'Taux invalide.')
    .refine((value) => Number(value) <= 100, 'Un taux ne dépasse pas 100 %.')
    .default('0'),
});
export type LoanApproval = z.infer<typeof loanApprovalSchema>;
export const loanRepaymentSchema = paymentDetailsSchema.extend({ amount: moneySchema });
export const loanDeferSchema = z.object({ month: monthSchema, deferred: z.boolean() });

export interface LoanSummary {
  id: string;
  staffId: string;
  staffName: string;
  kind: LoanKind;
  status: LoanStatus;
  reason: string;
  amount: string;
  rate: string;
  /** Montant à rembourser, intérêt compris. */
  total: string;
  months: number;
  monthly: string;
  startMonth: string;
  /** Déjà remboursé : versements directs et retenues de paies clôturées. */
  repaid: string;
  remaining: string;
  requestedAt: string;
}
export interface LoanRepayment {
  id: string;
  amount: string;
  /** Mois de paie pour une retenue ; null pour un remboursement direct. */
  month: string | null;
  /** Une retenue compte dans le solde quand sa paie est clôturée. */
  settled: boolean;
  payment: PaymentDetails | null;
  cancelledAt: string | null;
  cancelReason: string;
}
export interface LoanInstallment {
  month: string;
  amount: string;
  deferred: boolean;
}
export interface LoanDetail extends LoanSummary {
  requestedBy: string | null;
  decidedBy: string | null;
  decisionNote: string;
  disbursement: PaymentDetails | null;
  repayments: LoanRepayment[];
  schedule: LoanInstallment[];
}

/** Montant à rembourser et mensualité, arrondis au franc ; la dernière mensualité prend le reste. */
export function loanTerms(amount: string, rate: string, months: number) {
  const cents = toCents(amount);
  const total = cents + toFranc(cents * toCents(rate), 10_000n);
  const step = BigInt(months) * 100n;
  const monthly = ((total + step - 1n) / step) * 100n;
  return { total: fromCents(total), monthly: fromCents(monthly < total ? monthly : total) };
}

export interface LoanPlan {
  monthly: string;
  startMonth: string;
  deferredMonths: string[];
}
/** Retenue d'un mois de paie : la mensualité, sans jamais dépasser ce qui reste à rembourser. */
export function loanDeduction(plan: LoanPlan, month: string, remaining: string): string {
  const left = toCents(remaining);
  if (month < plan.startMonth || plan.deferredMonths.includes(month) || left <= 0n) return '0.00';
  const monthly = toCents(plan.monthly);
  return fromCents(monthly < left ? monthly : left);
}

export function nextMonth(month: string): string {
  const [year = 0, number = 0] = month.split('-').map(Number);
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
}
/** Échéances à venir à partir d'un mois, jusqu'au remboursement complet ; un mois reporté allonge la durée. */
export function loanSchedule(plan: LoanPlan, from: string, remaining: string): LoanInstallment[] {
  const schedule: LoanInstallment[] = [];
  let left = remaining;
  let month = from > plan.startMonth ? from : plan.startMonth;
  while (toCents(left) > 0n && schedule.length < 240) {
    const amount = loanDeduction(plan, month, left);
    schedule.push({ month, amount, deferred: plan.deferredMonths.includes(month) });
    left = fromCents(toCents(left) - toCents(amount));
    month = nextMonth(month);
  }
  return schedule;
}
