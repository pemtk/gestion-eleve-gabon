import { z } from 'zod';
import { formatMoney } from './staff.js';
import type { SalaryPayment } from './salary-payments.js';
import { monthSchema } from './attendance.js';
import {
  PAY_ITEM_KINDS,
  PAY_ITEM_METHODS,
  fromCents,
  toCents,
  type PayAdjustmentInput,
  type PayLine,
  type PayRule,
} from './payroll-calc.js';

/** Paie : rubriques de l'école, périodes mensuelles et bulletins. */
const amount = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Montant invalide.');
const rate = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,4})?$/, 'Taux invalide.')
  .refine((value) => Number(value) <= 100, 'Un taux ne dépasse pas 100 %.');
const optional = <T extends z.ZodType>(schema: T) => schema.nullable().default(null);

export const payItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Nommez la rubrique.').max(80),
    kind: z.enum(PAY_ITEM_KINDS),
    method: z.enum(PAY_ITEM_METHODS),
    amount: optional(amount),
    rate: optional(rate),
    employerRate: optional(rate),
    ceiling: optional(amount),
    taxable: z.boolean().default(true),
    brackets: z
      .array(z.object({ upTo: optional(amount), rate }))
      .max(20)
      .default([]),
    /** S'applique à tout le personnel payé ; sinon, seulement aux personnes choisies. */
    everyone: z.boolean().default(true),
    /** Personnes choisies, avec un montant propre s'il diffère. */
    people: z
      .array(z.object({ staffId: z.string().min(1), amount: optional(amount) }))
      .max(2000)
      .default([]),
  })
  .superRefine((item, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (item.method === 'Montant' && !item.amount) issue('amount', 'Indiquez le montant.');
    if (item.method === 'Taux' && !item.rate) issue('rate', 'Indiquez le taux.');
    if (item.method === 'Barème') {
      if (item.kind !== 'Impôt') issue('method', 'Un barème par tranches ne sert qu’à un impôt.');
      const limits = item.brackets.map((bracket) => bracket.upTo);
      const ordered = limits.every((limit, i) => {
        const last = i === limits.length - 1;
        const previous = limits[i - 1];
        if (!limit) return last;
        return !last && (!previous || toCents(limit) > toCents(previous));
      });
      if (!limits.length || !ordered)
        issue('brackets', 'Les tranches doivent se suivre, et la dernière être sans limite.');
    }
    if (!item.everyone && !item.people.length) issue('people', 'Choisissez au moins une personne.');
  })
  .transform((item) => ({
    ...item,
    amount: item.method === 'Montant' ? item.amount : null,
    rate: item.method === 'Taux' ? item.rate : null,
    brackets: item.method === 'Barème' ? item.brackets : [],
    employerRate: item.kind === 'Cotisation' ? item.employerRate : null,
    ceiling: item.kind === 'Cotisation' ? item.ceiling : null,
    people: item.everyone ? [] : item.people,
  }));
export type PayItemInput = z.infer<typeof payItemSchema>;
export interface PayItem extends PayRule {
  id: string;
  everyone: boolean;
  people: { staffId: string; amount: string | null }[];
}

export const payrollSettingsSchema = z.object({
  dayDivisor: z.number().int().min(1).max(31).nullable(),
});
export type PayrollSettings = z.infer<typeof payrollSettingsSchema>;

export const payrollPeriodSchema = z.object({ month: monthSchema });
export const payrollReopenSchema = z.object({
  reason: z.string().trim().min(1, 'Le motif est obligatoire.').max(300),
});
export const payAdjustmentSchema = z.object({
  label: z.string().trim().min(1, 'Nommez cet élément.').max(80),
  gain: z.boolean(),
  taxable: z.boolean().default(true),
  amount: amount.refine((value) => toCents(value) > 0n, 'Le montant doit être supérieur à zéro.'),
});

export const PAYROLL_STATUSES = ['Brouillon', 'Validée', 'Clôturée'] as const;
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number];

export interface PayrollPeriod {
  id: string;
  /** AAAA-MM */
  month: string;
  status: PayrollStatus;
  payslips: number;
  gross: string;
  net: string;
  employer: string;
  /** Déjà versé au personnel. */
  paid: string;
  closedAt: string | null;
}
export interface PayslipRow {
  id: string;
  staffId: string;
  number: string;
  name: string;
  jobTitle: string;
  gross: string;
  deductions: string;
  net: string;
  paid: string;
  /** Points à vérifier avant la validation. */
  warnings: string[];
}
export interface PayrollRevision {
  at: string;
  author: string | null;
  reason: string;
  net: string;
}
export interface PayrollPeriodDetail extends PayrollPeriod {
  rows: PayslipRow[];
  /** Personnes en poste sans contrat signé sur le mois : elles n'ont pas de bulletin. */
  withoutContract: { id: string; name: string }[];
  revisions: PayrollRevision[];
}
export interface PayAdjustment extends PayAdjustmentInput {
  id: string;
}
export interface Payslip extends PayslipRow {
  periodId: string;
  month: string;
  status: PayrollStatus;
  reference: string;
  contractReference: string;
  contractType: string;
  payMode: string;
  taxableBase: string;
  employer: string;
  lines: PayLine[];
  adjustments: PayAdjustment[];
  /** Versements, du plus récent au plus ancien, annulés compris. */
  payments: SalaryPayment[];
}

/** Calcul d'une ligne en clair : « 3,5 % de 267 500 FCFA », « 4 h × 3 500 FCFA ». */
export function payLineDetail({ base, rate }: Pick<PayLine, 'base' | 'rate'>): string {
  if (!base || !rate) return base ? formatMoney(base) : (rate ?? '');
  if (rate === 'barème') return `Barème appliqué à ${formatMoney(base)}`;
  return rate.endsWith('%') ? `${rate} de ${formatMoney(base)}` : `${rate} × ${formatMoney(base)}`;
}

/** Du brut au net : chaque retrait et sa part du brut (en %), puis le net. Les retraits nuls sont omis. */
export function payBreakdown(slip: Pick<Payslip, 'lines' | 'gross' | 'net'>) {
  const gross = toCents(slip.gross);
  const share = (cents: bigint) =>
    gross > 0n && cents > 0n ? Number((cents * 10_000n) / gross) / 100 : 0;
  const withheld = (['Cotisations', 'Impôts', 'Retenues'] as const).map((label) => {
    const total = slip.lines
      .filter((line) => line.group === label)
      .reduce((sum, line) => sum - toCents(line.amount), 0n);
    return { label, amount: fromCents(total), share: share(total) };
  });
  return {
    withheld: withheld.filter((part) => /[1-9]/.test(part.amount)),
    net: { amount: slip.net, share: share(toCents(slip.net)) },
  };
}

/** « 2026-12 » → « décembre 2026 ». */
export const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
