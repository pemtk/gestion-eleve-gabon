import { z } from 'zod';
import { fromCents, toCents } from './payroll-calc.js';
import { moneySchema, paymentDetailsSchema, type PaymentDetails } from './salary-payments.js';

/* Frais de scolarité : tarifs de l'année, réductions, encaissements et reste dû. Montants exacts, en texte. */

export const feeSchema = z.object({
  label: z.string().trim().min(1, 'Le nom du frais est obligatoire.').max(80),
  amount: moneySchema,
  dueOn: z.iso.date('Choisissez la date limite de paiement.'),
  /** Classes concernées ; vide = toute l'école. */
  classIds: z.array(z.string().min(1)).max(200).default([]),
});
export type FeeInput = z.infer<typeof feeSchema>;

export const feePaymentSchema = paymentDetailsSchema.extend({
  amount: moneySchema,
  /** Personne qui a remis l'argent. */
  payer: z.string().trim().max(120).default(''),
});
export type FeePaymentInput = z.infer<typeof feePaymentSchema>;

/** Réduction (bourse, fratrie, arrivée en cours d'année) ; « 0 » la retire. */
export const feeDiscountSchema = z
  .object({
    feeId: z.string().min(1),
    amount: z
      .string()
      .trim()
      .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Montant invalide.'),
    reason: z.string().trim().max(200).default(''),
  })
  .refine((discount) => toCents(discount.amount) === 0n || discount.reason, {
    path: ['reason'],
    message: 'Écrivez le motif de la réduction.',
  });
export type FeeDiscountInput = z.infer<typeof feeDiscountSchema>;

export const feeReminderSchema = z.object({
  studentIds: z.array(z.string().min(1)).min(1, 'Choisissez au moins un élève.').max(2000),
});

export interface Fee {
  id: string;
  year: string;
  label: string;
  amount: string;
  dueOn: string;
  classIds: string[];
}

/** Ce qu'un élève doit pour un frais, avant répartition des paiements. */
export interface Charge {
  feeId: string;
  year: string;
  label: string;
  dueOn: string;
  amount: string;
  discount: string;
  discountReason: string;
}
export const FEE_STATES = ['Payé', 'Payé en partie', 'À payer', 'En retard'] as const;
export type FeeState = (typeof FEE_STATES)[number];
export interface ChargeStatus extends Charge {
  /** Somme due après réduction. */
  net: string;
  left: string;
  state: FeeState;
}
export interface FeeBalance {
  due: string;
  paid: string;
  /** Reste à payer ; jamais négatif. */
  left: string;
  /** Part du reste dont la date limite est passée. */
  overdue: string;
  /** Versé en trop, après l'annulation ou la baisse d'un frais. */
  credit: string;
}

const positive = (cents: bigint) => (cents > 0n ? cents : 0n);

/** Répartit les sommes versées sur les frais, du plus ancien au plus récent, et calcule ce qui reste dû. */
export function settleCharges(
  charges: readonly Charge[],
  paid: string,
  today: string,
): { lines: ChargeStatus[]; balance: FeeBalance } {
  let available = toCents(paid);
  let due = 0n;
  let left = 0n;
  let overdue = 0n;
  const lines = [...charges]
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.label.localeCompare(b.label, 'fr'))
    .map((charge): ChargeStatus => {
      const net = positive(toCents(charge.amount) - toCents(charge.discount));
      const used = available < net ? available : net;
      available -= used;
      const rest = net - used;
      const late = charge.dueOn < today;
      due += net;
      left += rest;
      if (late) overdue += rest;
      const state = !rest ? 'Payé' : late ? 'En retard' : used ? 'Payé en partie' : 'À payer';
      return { ...charge, net: fromCents(net), left: fromCents(rest), state };
    });
  return {
    lines,
    balance: {
      due: fromCents(due),
      paid,
      left: fromCents(left),
      overdue: fromCents(overdue),
      credit: fromCents(available),
    },
  };
}

/** Numéro de reçu : suite continue propre à l'école. */
export const receiptNumber = (rank: number) => `R-${String(rank).padStart(6, '0')}`;

export interface FeePayment extends PaymentDetails {
  id: string;
  receipt: string;
  studentId: string;
  student: string;
  amount: string;
  payer: string;
  author: string | null;
  cancelledAt: string | null;
  cancelReason: string;
}

/** Ligne de la liste des comptes élèves. */
export interface FeeAccountRow extends FeeBalance {
  studentId: string;
  name: string;
  number: string;
  className: string;
  /** Élève parti qui doit encore de l'argent, ou à qui l'école en doit. */
  gone: boolean;
  /** Première personne à joindre. */
  contact: { name: string; phone: string } | null;
  /** Un parent au moins utilise l'application. */
  reachable: boolean;
}

/** Compte d'un élève : ses frais, ses paiements et son solde. */
export interface FeeStatement {
  student: { id: string; name: string; number: string; className: string };
  lines: ChargeStatus[];
  balance: FeeBalance;
  payments: FeePayment[];
}
