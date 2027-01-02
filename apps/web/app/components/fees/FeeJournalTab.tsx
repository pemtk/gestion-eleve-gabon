import { Link } from 'react-router';
import { formatMoney, sumMoney, type FeePayment } from '@sge/shared';
import { DataGrid, PeriodPicker } from '~/components/blocks';
import { paymentText } from '~/components/payments/payment-text';
import { Section, Tag } from '~/components/ui';

/** Onglet « Encaissements » : tout ce qui est entré en caisse pendant un mois, avec le total par mode. */
export function FeeJournalTab({
  payments,
  month,
  max,
}: {
  payments: FeePayment[];
  month: string;
  max: string;
}) {
  const valid = payments.filter((payment) => !payment.cancelledAt);
  const totals = [
    ['Tous modes', valid] as const,
    ...[...new Set(valid.map((payment) => payment.method))].map(
      (method) => [method, valid.filter((payment) => payment.method === method)] as const,
    ),
  ];
  return (
    <>
      <PeriodPicker type="month" name="mois" value={month} max={max} label="Encaissements de" />
      {valid.length > 0 && (
        <Section title="Total encaissé">
          <dl className="tnum flex flex-wrap gap-x-8 gap-y-3 text-[14px]">
            {totals.map(([label, list]) => (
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
        columns="minmax(0,.8fr) minmax(0,1.4fr) minmax(0,1fr) minmax(0,2fr)"
        head={['Reçu', 'Élève', 'Montant', 'Versement']}
        empty="Aucun encaissement pendant ce mois."
        rows={payments.map((payment) => [
          <a key="receipt" href={`/ecole/recu/${payment.id}`}>
            {payment.receipt}
          </a>,
          <Link key="student" to={`/ecole/scolarite/${payment.studentId}`}>
            {payment.student}
          </Link>,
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
            {payment.cancelledAt && (
              <span className="mt-1 block">
                <Tag tone="warn">Annulé</Tag> {payment.cancelReason}
              </span>
            )}
          </span>,
        ])}
      />
    </>
  );
}
