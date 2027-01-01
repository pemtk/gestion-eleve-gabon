import { colors } from '@sge/design-tokens';
import {
  longDate,
  todayIso,
  type ReportColumn,
  type ReportValue,
  type StaffReport,
} from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import {
  createPdf,
  heightOf,
  money,
  rule,
  write,
  type Pdf,
  type TextStyle,
} from '../../payroll/pdf/pdf-kit.js';

/* Rapport en PDF : A4 en largeur, en-tête de colonnes répété et pages numérotées. */

const PAGE = { width: 841.89, height: 595.28, left: 40, bottom: 545 };
const WIDTH = PAGE.width - PAGE.left * 2;
const GAP = 8;
/** Largeur du bloc de l'établissement, à droite de l'en-tête. */
const SCHOOL = 290;
const { neutral } = colors;
const HEAD: TextStyle = { font: 'strong', size: 8.5, color: neutral[700] };
const CELL: TextStyle = { size: 9 };
const TOTAL: TextStyle = { font: 'strong', size: 9 };
/** Place relative de chaque type de colonne. */
const WEIGHT: Record<ReportColumn['type'], number> = {
  text: 1.5,
  number: 0.9,
  money: 1.3,
  date: 1,
};

const dayOf = (iso: string) => iso.split('-').reverse().join('/');
function label(value: ReportValue, type: ReportColumn['type']): string {
  if (value === null) return '';
  if (type === 'money') return money(String(value));
  if (type === 'number') return String(value).replace('.', ',');
  return type === 'date' && /^\d{4}-/.test(String(value))
    ? dayOf(String(value))
    : String(value);
}

/** Dessine le tableau ligne par ligne, en ouvrant une page quand la suivante ne tient plus. */
class ReportTable {
  private y = 0;
  private readonly widths: number[];

  constructor(
    private readonly pdf: Pdf,
    private readonly report: StaffReport,
    private readonly brand: DocumentBrand,
  ) {
    const weights = report.columns.map(({ type }) => WEIGHT[type]);
    const all = weights.reduce((sum, weight) => sum + weight, 0);
    this.widths = weights.map((weight) => (WIDTH * weight) / all);
    this.page(true);
  }

  draw() {
    const { rows, totals } = this.report;
    for (const row of rows) this.line(row, CELL);
    if (!rows.length)
      write(
        this.pdf,
        'Aucune donnée pour cette période et ces filtres.',
        PAGE.left,
        this.y + 6,
        WIDTH,
        { size: 10.5, color: neutral[700] },
      );
    if (totals) this.line(totals, TOTAL);
  }

  private page(first: boolean) {
    const { pdf, report, brand } = this;
    const { ramp } = brand.palette;
    pdf.addPage({ size: 'A4', layout: 'landscape', margin: 0 });
    pdf.rect(0, 0, PAGE.width, 7).fill(ramp[500]);
    this.y = 30;
    if (first) {
      let left = PAGE.left;
      if (brand.logo) {
        pdf.image(brand.logo, left, 24, { fit: [70, 50], valign: 'center' });
        left += 84;
      }
      const right = PAGE.left + WIDTH - SCHOOL;
      const width = right - left - 10;
      write(pdf, report.title, left, 28, width, { font: 'title', size: 26 });
      const name = write(pdf, brand.name, right, 34, SCHOOL, {
        font: 'strong',
        size: 11,
        align: 'right',
      });
      const small = { size: 8.5, color: neutral[700] };
      const contact = brand.lines.length
        ? write(pdf, brand.lines.join('\n'), right, name + 2, SCHOOL, {
            ...small,
            align: 'right',
          })
        : name;
      const scope = write(pdf, report.scope, left, 62, width, {
        ...small,
        size: 9.5,
      });
      this.y = Math.max(scope, contact, brand.logo ? 74 : 0) + 14;
    }
    this.cells(
      report.columns.map((column) => column.label),
      HEAD,
      ramp[500],
    );
  }

  private line(row: ReportValue[], style: TextStyle) {
    const texts = row.map((value, i) =>
      label(value, this.report.columns[i]!.type),
    );
    if (this.y + this.height(texts, style) > PAGE.bottom) this.page(false);
    this.cells(texts, style, neutral[300]);
  }

  private height(texts: string[], style: TextStyle): number {
    return Math.max(
      ...texts.map((text, i) =>
        heightOf(this.pdf, text || ' ', this.widths[i]! - GAP, style),
      ),
    );
  }

  private cells(texts: string[], style: TextStyle, line: string) {
    const height = this.height(texts, style);
    let x = PAGE.left;
    texts.forEach((text, i) => {
      const { type } = this.report.columns[i]!;
      write(this.pdf, text, x, this.y, this.widths[i]! - GAP, {
        ...style,
        align: type === 'number' || type === 'money' ? 'right' : 'left',
      });
      x += this.widths[i]!;
    });
    this.y += height + 5;
    rule(this.pdf, this.y, PAGE.left, PAGE.left + WIDTH, line);
    this.y += 5;
  }
}

export function reportPdf(
  report: StaffReport,
  brand: DocumentBrand,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = createPdf(report.title, brand.name);
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    new ReportTable(pdf, report, brand).draw();
    const { count } = pdf.bufferedPageRange();
    const day = longDate(new Date(`${todayIso()}T12:00:00`));
    for (let index = 0; index < count; index += 1) {
      pdf.switchToPage(index);
      write(
        pdf,
        [`Édité le ${day} · page ${index + 1} sur ${count}`, brand.footer]
          .filter(Boolean)
          .join(' · '),
        PAGE.left,
        PAGE.height - 32,
        WIDTH,
        { size: 8, color: neutral[600] },
      );
    }
    pdf.end();
  });
}
