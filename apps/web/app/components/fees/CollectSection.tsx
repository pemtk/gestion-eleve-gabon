import { Form, useNavigation } from 'react-router';
import { formatMoney, toCents, type FeeStatement, type PaymentSettings } from '@sge/shared';
import { PaymentFields } from '~/components/payments/PaymentFields';
import { paymentText } from '~/components/payments/payment-text';
import { ReasonButton } from '~/components/payments/ReasonButton';
import { Button, Field, Input, Section } from '~/components/ui';

/** Encaisser un versement, total ou partiel, puis la liste des reçus de l'élève. */
export function CollectSection({
  statement: { balance, payments },
  settings,
  today,
  editable,
}: {
  statement: FeeStatement;
  settings: PaymentSettings;
  today: string;
  /** Peut annuler un encaissement. */
  editable: boolean;
}) {
  const busy = useNavigation().state !== 'idle';
  return (
    <>
      {toCents(balance.left) > 0n && (
        <Section title="Encaisser">
          <Form
            method="post"
            key={`${payments.length}-${balance.paid}`}
            className="flex flex-col gap-3"
          >
            <input type="hidden" name="intent" value="pay" />
            <Field
              label="Montant reçu (FCFA)"
              hint={`Reste à payer : ${formatMoney(balance.left)}.`}
            >
              <Input name="amount" inputMode="decimal" required className="tnum" />
            </Field>
            <Field label="Remis par (facultatif)">
              <Input name="payer" maxLength={120} />
            </Field>
            <PaymentFields settings={settings} today={today} />
            <Button type="submit" icon="check" disabled={busy}>
              Encaisser et créer le reçu
            </Button>
          </Form>
        </Section>
      )}
      <Section title="Reçus">
        {!payments.length && (
          <p className="text-[14px] text-neutral-700">Aucun versement pour l’instant.</p>
        )}
        <ul>
          {payments.map((payment) => (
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
                <a href={`/ecole/recu/${payment.id}`} className="text-[12.5px]">
                  Reçu {payment.receipt}
                </a>
              </div>
              {editable && !payment.cancelledAt && (
                <ReasonButton
                  label="Annuler"
                  title={`Annuler le reçu ${payment.receipt}`}
                  intent="cancelPayment"
                  id={payment.id}
                  hint="Le reçu reste dans l’historique, barré, avec votre motif. La somme redevient due."
                />
              )}
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
