import {
  formatMoney,
  plural,
  type ReportColumn,
  type ReportValue,
  type StaffReport,
} from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { Section, cx } from '~/components/ui';

/** Au-delà, l'écran montre le début : les fichiers contiennent toutes les lignes. */
const SHOWN = 200;
const isRight = ({ type }: ReportColumn) => type === 'number' || type === 'money';

function text(value: ReportValue, { type }: ReportColumn): string {
  if (value === null) return '';
  if (type === 'money') return formatMoney(String(value));
  if (type === 'number') return String(value).replace('.', ',');
  if (type === 'date') return String(value).split('-').reverse().join('/');
  return String(value);
}

/** Tableau d'un rapport : en-têtes, lignes et total. */
export function ReportTable({ report }: { report: StaffReport }) {
  const { columns, rows, totals } = report;
  if (!rows.length)
    return (
      <EmptyState
        icon="file-text"
        title="Aucune donnée"
        text="Rien ne correspond à cette période et à ces filtres."
      />
    );
  const cells = (values: ReportValue[]) =>
    values.map((value, index) => (
      <td
        key={index}
        data-label={index ? columns[index]!.label : undefined}
        className={cx('px-2 py-2.5', isRight(columns[index]!) && 'text-right whitespace-nowrap')}
      >
        {text(value, columns[index]!)}
      </td>
    ));
  return (
    <Section title={report.title} note={plural(rows.length, 'ligne')} className="overflow-x-auto">
      <p className="mb-3 text-[13px] text-neutral-700">{report.scope}</p>
      <table className="tnum data-table w-full sm:min-w-[640px] text-[13.5px]">
        <thead>
          <tr className="border-b border-accent-400 text-left text-[12px] text-neutral-700">
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className={cx(
                  'px-2 py-2 align-bottom font-normal',
                  isRight(column) && 'text-right',
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, SHOWN).map((row, index) => (
            <tr key={index} className="border-b border-divider">
              {cells(row)}
            </tr>
          ))}
        </tbody>
        {totals && (
          <tfoot>
            <tr className="font-semibold">{cells(totals)}</tr>
          </tfoot>
        )}
      </table>
      {rows.length > SHOWN && (
        <p className="mt-3 text-[13px] text-neutral-700">
          Les {SHOWN} premières lignes sont affichées. Téléchargez le rapport pour les lire toutes.
        </p>
      )}
    </Section>
  );
}
