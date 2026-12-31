import { Link } from 'react-router';
import { formatMoney, fromCents, monthLabel, toCents, type PayrollPeriod } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Tag, toneOf } from '~/components/ui';

/** Paies de l'école, de la plus récente à la plus ancienne. */
export function PeriodsTable({ periods }: { periods: PayrollPeriod[] }) {
  return (
    <DataGrid
      columns="minmax(0,1.3fr) minmax(0,.8fr) repeat(3, minmax(0,1.2fr)) minmax(0,1fr)"
      head={['Mois', 'Bulletins', 'Brut', 'Net à payer', 'Reste à payer', 'État']}
      empty="Aucune paie préparée pour le moment."
      rows={periods.map((period) => [
        <Link key="month" to={`/ecole/paie/${period.id}`} className="first-letter:uppercase">
          {monthLabel(period.month)}
        </Link>,
        period.payslips,
        formatMoney(period.gross),
        formatMoney(period.net),
        period.status === 'Clôturée'
          ? formatMoney(fromCents(toCents(period.net) - toCents(period.paid)))
          : '—',
        <Tag key="status" tone={toneOf(period.status)}>
          {period.status}
        </Tag>,
      ])}
    />
  );
}
