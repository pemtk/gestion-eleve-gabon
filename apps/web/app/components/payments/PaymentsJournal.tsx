import { Link } from 'react-router';
import { formatMoney, monthLabel, sumMoney, type SalaryPayment } from '@sge/shared';
import { DataGrid, PeriodPicker } from '~/components/blocks';
import { Section, Tag } from '~/components/ui';
import { paymentText } from './payment-text';

/** Salaires versés pendant un mois civil, avec le total par mode de paiement. */
export function PaymentsJournal({
  payments,
  month,
  max,
}: {
  payments: SalaryPayment[];
  month: string;
  max: string;
}) {
  const valid = payments.filter((payment) => !payment.cancelledAt);
  const methods = [...new Set(valid.map((payment) => payment.method))];
  return (
    <>
      <PeriodPicker type="month" name="mois" value={month} max={max} label="Versements de" />
      {valid.length > 0 && (
        <Section title="Total versé">
          <dl className="tnum flex flex-wrap gap-x-8 gap-y-3 text-[14px]">
            {[
              ['Tous modes', valid] as const,
              ...methods.map(
                (method) => [method, valid.filter((payment) => payment.method === method)] as const,
              ),
            ].map(([label, list]) => (
              <div key={label}>
                <dt className="text-[12.5px] text-neutral-700">{label}</dt>
                <dd className="font-semibold">
                  {formatMoney(sumMoney(list.map((payment) => payment.amount)))}
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
      <DataGrid
        columns="minmax(0,1.4fr) minmax(0,1fr) minmax(0,2fr) minmax(0,1fr)"
        head={['Personne', 'Montant', 'Versement', 'État']}
        empty="Aucun salaire versé pendant ce mois."
        rows={payments.map((payment) => [
          <span key="name">
            {payment.slipId ? (
              <Link to={`/ecole/paie/bulletin/${payment.slipId}`}>{payment.staffName}</Link>
            ) : (
              payment.staffName
            )}
            <span className="block text-[12px] text-neutral-600">
              Paie de {monthLabel(payment.month)}
            </span>
          </span>,
          <span key="amount" className={payment.cancelledAt ? 'line-through' : undefined}>
            {formatMoney(payment.amount)}
          </span>,
          <span key="how">
            {paymentText(payment)}
            {payment.author && (
              <span className="block text-[12px] text-neutral-600">
                Enregistré par {payment.author}
              </span>
            )}
          </span>,
          payment.cancelledAt ? (
            <span key="state">
              <Tag tone="warn">Annulé</Tag>
              <span className="block text-[12px] text-neutral-600">{payment.cancelReason}</span>
            </span>
          ) : (
            'Enregistré'
          ),
        ])}
      />
    </>
  );
}
