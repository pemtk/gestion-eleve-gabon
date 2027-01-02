import { colors } from '@sge/design-tokens';
import {
  formatAverage,
  rankLabel,
  type ReportCardContent,
  type ReportCardSubject,
} from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import {
  heightOf,
  PAGE,
  rule,
  write,
  type Pdf,
  type TextStyle,
} from '../../branding/pdf-kit.js';

const { neutral } = colors;

interface Column {
  label: string;
  width: number;
  align?: 'right';
  value: (line: ReportCardSubject) => string;
  style?: TextStyle;
}
const number = { align: 'right' } as const;
const COLUMNS: Column[] = [
  { label: 'Matière', width: 128, value: (line) => line.subject },
  {
    label: 'Moy.',
    width: 40,
    ...number,
    value: (line) => formatAverage(line.average),
    style: { font: 'strong' },
  },
  {
    label: 'Coef.',
    width: 34,
    ...number,
    value: (line) => String(line.coefficient),
  },
  {
    label: 'Total',
    width: 46,
    ...number,
    value: (line) => formatAverage(line.average * line.coefficient),
  },
  {
    label: 'Rang',
    width: 36,
    ...number,
    value: (line) => rankLabel(line.rank),
  },
  {
    label: 'Classe',
    width: 42,
    ...number,
    value: (line) => formatAverage(line.classAverage),
  },
  { label: 'Appréciation', width: 181.28, value: (line) => line.remark },
];
const GAP = 8;
const SMALL = { size: 7.5, color: neutral[700] };
const REMARK = { size: 8 };

/** Écrit une ligne de cellules ; les nombres s'alignent à droite, l'appréciation garde une marge à gauche. */
function cells(
  pdf: Pdf,
  y: number,
  text: (column: Column) => string,
  style: (column: Column) => TextStyle,
) {
  let x = PAGE.left;
  for (const column of COLUMNS) {
    const inset = column.label === 'Appréciation' ? GAP : 0;
    write(pdf, text(column), x + inset, y, column.width - inset, {
      align: column.align,
      ...style(column),
    });
    x += column.width;
  }
}

/** Tableau des matières, puis le total des points ; `room` ouvre une page si la ligne ne tient plus. */
export function drawSubjects(
  pdf: Pdf,
  brand: DocumentBrand,
  card: ReportCardContent,
  start: number,
  room: (y: number, height: number) => number,
): number {
  const { ramp } = brand.palette;
  cells(
    pdf,
    start,
    (column) => column.label,
    () => ({ size: 8, color: ramp[800] }),
  );
  let y = start + 14;
  rule(pdf, y, PAGE.left, PAGE.right, ramp[400]);
  const remarkWidth = COLUMNS.at(-1)!.width - GAP;
  for (const line of card.subjects) {
    const nameHeight =
      heightOf(pdf, line.subject, COLUMNS[0]!.width, { font: 'strong' }) +
      (line.teacher
        ? heightOf(pdf, line.teacher, COLUMNS[0]!.width, SMALL)
        : 0);
    const height =
      Math.max(nameHeight, heightOf(pdf, line.remark, remarkWidth, REMARK)) + 6;
    y = room(y, height);
    cells(
      pdf,
      y + 3,
      (column) => column.value(line),
      (column) => ({
        ...(column.label === 'Matière' ? { font: 'strong' as const } : {}),
        ...(column.label === 'Appréciation' ? REMARK : {}),
        ...column.style,
      }),
    );
    if (line.teacher)
      write(
        pdf,
        line.teacher,
        PAGE.left,
        y +
          4 +
          heightOf(pdf, line.subject, COLUMNS[0]!.width, { font: 'strong' }),
        COLUMNS[0]!.width,
        SMALL,
      );
    y += height;
    rule(pdf, y);
  }
  const weight = card.subjects.reduce((sum, line) => sum + line.coefficient, 0);
  const points = card.subjects.reduce(
    (sum, line) => sum + line.average * line.coefficient,
    0,
  );
  y = room(y, 22);
  const totals: Record<string, string> = {
    Matière: 'Total',
    'Coef.': String(weight),
    Total: formatAverage(points),
  };
  cells(
    pdf,
    y + 5,
    (column) => totals[column.label] ?? '',
    () => ({ font: 'strong' }),
  );
  return y + 27;
}
