import { Form, useNavigation } from 'react-router';
import {
  formatMoney,
  fromCents,
  payState,
  toCents,
  type PaymentSettings,
  type Payslip,
} from '@sge/shared';
import { Button, Field, FilePicker, Input, Section, Tag, toneOf } from '~/components/ui';
import { PaymentFields } from './PaymentFields';
import { ReasonButton } from './ReasonButton';
import { paymentText } from './payment-text';

/** Paiement d'un salaire : reste dû, versements déjà faits et nouveau versement, total ou partiel. */
export function PaymentsPanel({
  slip,
  settings,
  today,
}: {
  slip: Payslip;
  /** Absent si la personne connectée ne peut pas enregistrer de paiement. */
  settings: PaymentSettings | null;
  today: string;
}) {
  const busy = useNavigation().state !== 'idle';
  const left = toCents(slip.net) - toCents(slip.paid);
  const state = payState(slip.net, slip.paid);
  return (
    <Section title="Paiement">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <span className="tnum text-[14px]">
          {left > 0n
            ? `Reste à payer : ${formatMoney(fromCents(left))}`
            : 'Salaire entièrement versé'}
        </span>
        <Tag tone={toneOf(state)}>{state}</Tag>
      </div>
      <ul>
        {slip.payments.map((payment) => (
          <li
            key={payment.id}
            className="tnum flex items-start gap-3 border-t border-divider py-2.5 text-[14px]"
          >
            <div className="min-w-0 flex-1">
              <span className={payment.cancelledAt ? 'line-through' : 'font-semibold'}>
                {formatMoney(payment.amount)}
              </span>
              <span className="block text-[12.5px] text-neutral-600">{paymentText(payment)}</span>
              {payment.cancelledAt && (
                <span className="block text-[12.5px] text-neutral-700">
                  Annulé : {payment.cancelReason}
                </span>
              )}
              {payment.fileId && (
                <a
                  href={`/fichiers/${payment.fileId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[12.5px]"
                >
                  Voir le justificatif
                </a>
              )}
            </div>
            {settings && !payment.cancelledAt && (
              <ReasonButton
                label="Annuler"
                title={`Annuler le versement de ${formatMoney(payment.amount)}`}
                intent="cancelPayment"
                id={payment.id}
                hint="Le versement reste visible dans l’historique, barré, avec votre motif."
              />
            )}
          </li>
        ))}
      </ul>
      {settings && left > 0n && (
        <Form
          method="post"
          encType="multipart/form-data"
          key={`${slip.payments.length}-${slip.paid}`}
          className="mt-3 flex flex-col gap-3 border-t border-divider pt-4"
        >
          <input type="hidden" name="intent" value="pay" />
          <Field label="Montant versé (FCFA)" hint="Modifiez-le pour un paiement partiel.">
            <Input
              name="amount"
              inputMode="decimal"
              required
              defaultValue={formatMoney(fromCents(left), '').trim()}
            />
          </Field>
          <PaymentFields settings={settings} today={today} />
          <FilePicker name="file" kind="staff" label="Justificatif (facultatif)" />
          <Button type="submit" icon="check" disabled={busy}>
            Enregistrer le paiement
          </Button>
        </Form>
      )}
    </Section>
  );
}
