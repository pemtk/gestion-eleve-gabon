import { Link } from 'react-router';
import { formatMoney, monthLabel, type LoanSummary } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Tag, toneOf } from '~/components/ui';

const OPEN = ['Accordé', 'Versé'];

/** Avances et prêts, de la demande la plus récente à la plus ancienne. */
export function LoansTable({ loans }: { loans: LoanSummary[] }) {
  return (
    <DataGrid
      columns="minmax(0,1.5fr) minmax(0,1.1fr) minmax(0,1.1fr) minmax(0,1.4fr) minmax(0,.9fr)"
      head={['Personne', 'Montant', 'Reste dû', 'Retenue', 'État']}
      empty="Aucune avance ni aucun prêt ici."
      rows={loans.map((loan) => [
        <span key="name">
          <Link to={`/ecole/avances/${loan.id}`}>{loan.staffName}</Link>
          <span className="block text-[12px] text-neutral-600">
            {loan.kind} · {loan.reason}
          </span>
        </span>,
        formatMoney(loan.amount),
        loan.status === 'Versé' ? formatMoney(loan.remaining) : '—',
        OPEN.includes(loan.status) ? (
          <span key="plan">
            {formatMoney(loan.monthly)}
            <span className="block text-[12px] text-neutral-600">
              dès {monthLabel(loan.startMonth)}
            </span>
          </span>
        ) : (
          '—'
        ),
        <Tag key="state" tone={toneOf(loan.status)}>
          {loan.status}
        </Tag>,
      ])}
    />
  );
}
