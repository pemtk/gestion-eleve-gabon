import type { StaffReport } from '@sge/shared';
import { csvCell } from '../staff-csv.js';

/** Rapport au format CSV (séparateur « ; », virgule décimale), lu directement par Excel en français. */
export function reportCsv(report: StaffReport): string {
  const { columns } = report;
  const lines = [...report.rows, ...(report.totals ? [report.totals] : [])];
  return [
    columns.map((column) => csvCell(column.label)).join(';'),
    ...lines.map((row) =>
      row
        .map((value, index) => {
          const { type } = columns[index]!;
          if (value === null) return '';
          // Un nombre négatif est une vraie valeur, pas une formule.
          return type === 'number' || type === 'money'
            ? String(value).replace('.', ',')
            : csvCell(String(value));
        })
        .join(';'),
    ),
  ].join('\r\n');
}
