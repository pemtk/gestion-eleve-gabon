import { Link } from 'react-router';
import { formatMoney, fromCents, payState, plural, toCents, type PayslipRow } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Tag, toneOf } from '~/components/ui';

const nameCell = (row: PayslipRow) => (
  <span key="name">
    <Link to={`/ecole/paie/bulletin/${row.id}`}>{row.name}</Link>
    <span className="block text-[12px] text-neutral-600">
      {row.number} · {row.jobTitle}
    </span>
  </span>
);

/** Salaires d'une paie clôturée : ce qui est dû, versé et restant. */
export function SalariesTable({ rows }: { rows: PayslipRow[] }) {
  return (
    <DataGrid
      columns="minmax(0,1.7fr) minmax(0,1fr) repeat(3, minmax(0,1.1fr))"
      head={['Personne', 'Paiement', 'Net à payer', 'Versé', 'Reste']}
      rows={rows.map((row) => {
        const state = payState(row.net, row.paid);
        return [
          nameCell(row),
          <Tag key="state" tone={toneOf(state)}>
            {state}
          </Tag>,
          formatMoney(row.net),
          formatMoney(row.paid),
          formatMoney(fromCents(toCents(row.net) - toCents(row.paid))),
        ];
      })}
    />
  );
}

/** Bulletins d'une paie, avec les points à vérifier. */
export function PayslipsTable({ rows }: { rows: PayslipRow[] }) {
  return (
    <DataGrid
      columns="minmax(0,1.7fr) repeat(3, minmax(0,1.1fr)) minmax(0,1fr)"
      head={['Personne', 'Net à payer', 'Brut', 'Retenues', 'Vérification']}
      empty="Aucun contrat signé en vigueur sur ce mois."
      rows={rows.map((row) => [
        nameCell(row),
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
