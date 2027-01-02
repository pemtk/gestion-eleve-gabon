import { z } from 'zod';
import { todayIso } from './format.js';
import { toCents } from './payroll-calc.js';

/** Paiement des salaires : ce qui est réellement versé, distinct du net calculé sur le bulletin. */
export const moneySchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Montant invalide.')
  .refine((value) => toCents(value) > 0n, 'Le montant doit être supérieur à zéro.');

const names = (max: number) =>
  z
    .array(z.string().trim().min(1).max(60))
    .max(max)
    .refine(
      (list) => new Set(list.map((name) => name.toLowerCase())).size === list.length,
      'Un même nom figure deux fois dans la liste.',
    );
export const paymentSettingsSchema = z.object({
  methods: names(20).refine((list) => list.length > 0, 'Gardez au moins un mode de paiement.'),
  /** Caisses et comptes de l'école, proposés à la saisie. */
  accounts: names(30),
});
export type PaymentSettings = z.infer<typeof paymentSettingsSchema>;
export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  methods: ['Espèces', 'Virement bancaire', 'Chèque', 'Mobile Money'],
  accounts: [],
};

/** Comment et quand l'argent a circulé : commun aux salaires, aux avances et aux remboursements. */
export const paymentDetailsSchema = z.object({
  paidOn: z.iso
    .date('Date de paiement invalide.')
    .refine((day) => day <= todayIso(), 'La date de paiement ne peut pas être à venir.'),
  method: z.string().trim().min(1, 'Choisissez le mode de paiement.').max(60),
  account: z.string().trim().max(60).default(''),
  reference: z.string().trim().max(80).default(''),
});
export type PaymentDetails = z.infer<typeof paymentDetailsSchema>;
export const salaryPaymentSchema = paymentDetailsSchema.extend({
  amount: moneySchema,
  fileId: z.string().min(1).nullable().default(null),
});
export type SalaryPaymentInput = z.infer<typeof salaryPaymentSchema>;
/** Paiement groupé : chaque bulletin choisi reçoit exactement ce qui lui reste dû. */
export const groupPaymentSchema = paymentDetailsSchema.extend({
  slipIds: z.array(z.string().min(1)).min(1, 'Choisissez au moins une personne.').max(2000),
});
export type GroupPaymentInput = z.infer<typeof groupPaymentSchema>;
export const cancelReasonSchema = z.object({
  reason: z.string().trim().min(1, 'Le motif est obligatoire.').max(300),
});

export interface SalaryPayment extends PaymentDetails {
  id: string;
  slipId: string | null;
  staffName: string;
  /** Mois de paie réglé (AAAA-MM). */
  month: string;
  amount: string;
  fileId: string | null;
  author: string | null;
  createdAt: string;
  cancelledAt: string | null;
  cancelReason: string;
}

export const PAY_STATES = ['À payer', 'Payé en partie', 'Payé'] as const;
/** État d'un salaire dû, d'après ce qui a été versé. */
export function payState(net: string, paid: string): (typeof PAY_STATES)[number] {
  if (toCents(paid) >= toCents(net)) return 'Payé';
  return toCents(paid) > 0n ? 'Payé en partie' : 'À payer';
}
