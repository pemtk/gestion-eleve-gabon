import type { PaymentDetails } from '@sge/shared';
import { dateLabel } from '~/lib/date';
import { str } from '~/lib/form';

/** « 31 décembre 2026 · Mobile Money · Caisse principale · réf. 4512 ». */
export const paymentText = (payment: PaymentDetails) =>
  [
    dateLabel(payment.paidOn),
    payment.method,
    payment.account,
    payment.reference && `réf. ${payment.reference}`,
  ]
    .filter(Boolean)
    .join(' · ');

/** Champs de `PaymentFields` lus dans le formulaire envoyé. */
export const paymentBody = (fd: FormData): PaymentDetails => ({
  paidOn: str(fd, 'paidOn'),
  method: str(fd, 'method'),
  account: str(fd, 'account'),
  reference: str(fd, 'reference'),
});
