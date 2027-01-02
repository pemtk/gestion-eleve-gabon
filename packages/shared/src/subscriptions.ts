import { z } from 'zod';
import { todayIso } from './format.js';

/* Abonnement d'une organisation : essai de 30 jours, période payée, état affiché. */

export const TRIAL_DAYS = 30;

export interface SubscriptionPeriod {
  active: boolean;
  trial: boolean;
  /** Dernier jour couvert (AAAA-MM-JJ) ; null = pas d'échéance enregistrée. */
  endsOn: string | null;
}

const daysUntil = (day: string, today: string) =>
  Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);

/** Un essai terminé ou un abonnement suspendu passe en consultation seule ; une échéance payée dépassée se relance, sans couper l'école. */
export function isSuspended(period: SubscriptionPeriod, today = todayIso()): boolean {
  return !period.active || (period.trial && !!period.endsOn && period.endsOn < today);
}

/** État affiché : « Actif », « Essai · 12 j », « Essai terminé », « À renouveler » ou « Suspendu ». */
export function subscriptionStatus(period: SubscriptionPeriod, today = todayIso()): string {
  if (!period.active) return 'Suspendu';
  const late = !!period.endsOn && period.endsOn < today;
  if (period.trial)
    return late ? 'Essai terminé' : `Essai · ${daysUntil(period.endsOn ?? today, today)} j`;
  return late ? 'À renouveler' : 'Actif';
}

export const PAYMENT_METHODS = ['Espèces', 'Mobile Money', 'Virement', 'Chèque'] as const;

/** Paiement d'abonnement reçu hors de la plateforme et saisi par l'administrateur. */
export const subscriptionPaymentSchema = z
  .object({
    amount: z.number().int('Montant en francs CFA, sans centimes.').positive('Montant invalide.'),
    method: z.enum(PAYMENT_METHODS),
    reference: z.string().trim().max(100).default(''),
    paidOn: z.iso
      .date('Date de paiement invalide.')
      .refine((day) => day <= todayIso(), 'La date de paiement ne peut pas être à venir.'),
    coversFrom: z.iso.date('Début de période invalide.'),
    coversTo: z.iso.date('Fin de période invalide.'),
  })
  .refine((payment) => payment.coversTo >= payment.coversFrom, {
    path: ['coversTo'],
    message: 'La période doit finir après son début.',
  });

export interface SubscriptionPayment {
  id: string;
  amount: number;
  method: string;
  reference: string;
  paidOn: string;
  coversFrom: string;
  coversTo: string;
}
