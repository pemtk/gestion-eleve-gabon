import { Link } from 'react-router';
import { formatMoney, plural, type PayslipRow } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Tag } from '~/components/ui';

/** Bulletins d'une paie, avec les points à vérifier. */
export function PayslipsTable({ rows }: { rows: PayslipRow[] }) {
  return (
    <DataGrid
      columns="minmax(0,1.7fr) repeat(3, minmax(0,1.1fr)) minmax(0,1fr)"
      head={['Personne', 'Net à payer', 'Brut', 'Retenues', 'Vérification']}
      empty="Aucun contrat signé en vigueur sur ce mois."
      rows={rows.map((row) => [
        <span key="name">
          <Link to={`/ecole/paie/bulletin/${row.id}`}>{row.name}</Link>
          <span className="block text-[12px] text-neutral-600">
            {row.number} · {row.jobTitle}
          </span>
        </span>,
        <strong key="net" className="font-semibold">
          {formatMoney(row.net)}
        </strong>,
        formatMoney(row.gross),
        formatMoney(row.deductions),
        row.warnings.length ? (
          <Tag key="warn" tone="warn">
            {plural(row.warnings.length, 'point')} à voir
          </Tag>
        ) : (
          '—'
        ),
      ])}
    />
  );
}
