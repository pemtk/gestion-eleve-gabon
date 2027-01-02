import { colors } from '@sge/design-tokens';
import { formatAverage, type ReportCardContent } from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import {
  box,
  heightOf,
  PAGE,
  rule,
  write,
  type Pdf,
} from '../../branding/pdf-kit.js';
import {
  drawSignature,
  signatureHeight,
} from '../../branding/pdf-signature.js';
import {
  drawReportCardHeader,
  drawReportCardHero,
} from './report-card-header.js';
import { drawSubjects } from './report-card-table.js';
import type { PrintableReportCard } from './report-cards-pdf.js';

const WIDTH = PAGE.right - PAGE.left;
const { neutral } = colors;
const FACT_COLUMNS = 3;
const SIGNATURE_ROOM = 44;

/** Faits de la période, en trois colonnes : la classe, puis l'assiduité ou l'année. */
function summary(card: ReportCardContent): [string, string][] {
  const { attendance, yearly } = card;
  return [
    ['Moyenne de la classe', formatAverage(card.classAverage)],
    [
      'Moyennes extrêmes',
      `${formatAverage(card.lowest)} / ${formatAverage(card.highest)}`,
    ],
    ...(attendance
      ? ([
          ['Absences relevées', String(attendance.absences)],
          ['Non justifiées', String(attendance.unjustified)],
          ['Retards', String(attendance.late)],
        ] as [string, string][])
      : []),
    ...(yearly
      ? ([
          ...yearly.terms.map((term): [string, string] => [
            term.trimester,
            formatAverage(term.average),
          ]),
          ['Moyenne annuelle', formatAverage(yearly.average)],
        ] as [string, string][])
      : []),
  ];
}

function drawSummary(pdf: Pdf, facts: [string, string][], y: number): number {
  const column = (WIDTH - 2 * 20) / FACT_COLUMNS;
  facts.forEach(([label, value], index) => {
    const x = PAGE.left + (index % FACT_COLUMNS) * (column + 20);
    const top = y + Math.floor(index / FACT_COLUMNS) * 17;
    write(pdf, label, x, top, column - 62, { size: 9, color: neutral[700] });
    write(pdf, value, x + column - 70, top, 70, {
      size: 9,
      font: 'strong',
      align: 'right',
    });
    rule(pdf, top + 14, x, x + column);
  });
  return y + Math.ceil(facts.length / FACT_COLUMNS) * 17 + 12;
}

/** Appréciation générale ; un cadre vide reste à remplir à la main si rien n'est saisi. */
function drawAppreciation(pdf: Pdf, text: string, y: number, height: number) {
  box(pdf, PAGE.left, y, WIDTH, height, '#ffffff', neutral[300]);
  write(pdf, 'Appréciation générale', PAGE.left + 14, y + 8, WIDTH - 28, {
    size: 8.5,
    color: neutral[700],
  });
  write(pdf, text, PAGE.left + 14, y + 21, WIDTH - 28, { size: 10 });
}

/** Dessine un bulletin sur une page A4, ou plus si les matières sont nombreuses. */
export function drawReportCard(
  pdf: Pdf,
  brand: DocumentBrand,
  { content: card, date }: PrintableReportCard,
): void {
  const addPage = () => pdf.addPage({ size: 'A4', margin: 0 });
  addPage();
  const first = pdf.bufferedPageRange().count - 1;
  const room = (y: number, height: number): number => {
    if (y + height <= PAGE.bottom - 8) return y;
    addPage();
    write(
      pdf,
      `${card.student}, ${card.trimester} (suite)`,
      PAGE.left,
      34,
      WIDTH,
      { size: 8.5, color: neutral[700] },
    );
    return 56;
  };
  let y = drawReportCardHeader(pdf, brand, card, date);
  y = drawReportCardHero(pdf, brand, card, y);
  y = drawSubjects(pdf, brand, card, y, room);
  const facts = summary(card);
  y = drawSummary(
    pdf,
    facts,
    room(y, Math.ceil(facts.length / FACT_COLUMNS) * 17 + 12),
  );
  const appreciation = Math.max(
    54,
    heightOf(pdf, card.appreciation, WIDTH - 28, { size: 10 }) + 32,
  );
  y = room(y, appreciation);
  drawAppreciation(pdf, card.appreciation, y, appreciation);
  y += appreciation + 12;
  const signatures = Math.max(SIGNATURE_ROOM, signatureHeight(brand));
  y = room(y, signatures);
  write(pdf, 'Signature du parent ou du tuteur', PAGE.left, y, 220, {
    size: 8.5,
    color: neutral[700],
  });
  drawSignature(pdf, brand, y);

  const pages = pdf.bufferedPageRange().count - first;
  const style = { size: 8, color: neutral[700] };
  for (let page = 0; page < pages; page++) {
    pdf.switchToPage(first + page);
    rule(pdf, PAGE.bottom);
    const text = [
      `${brand.name} · ${card.student} · ${card.trimester}`,
      brand.footer,
    ];
    write(
      pdf,
      text.filter(Boolean).join('\n'),
      PAGE.left,
      PAGE.bottom + 8,
      WIDTH - 80,
      style,
    );
    if (pages > 1)
      write(
        pdf,
        `${page + 1} / ${pages}`,
        PAGE.right - 60,
        PAGE.bottom + 8,
        60,
        { ...style, align: 'right' },
      );
  }
}
