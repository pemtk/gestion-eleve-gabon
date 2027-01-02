import { colors, type AccentPalette } from '@sge/design-tokens';
import {
  monthLabel,
  payBreakdown,
  payLineDetail,
  PAY_LINE_GROUPS,
  sumMoney,
  type Payslip,
} from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import { drawPayslipHeader } from './payslip-header.js';
import {
  drawSignature,
  signatureHeight,
} from '../../branding/pdf-signature.js';
import {
  box,
  heightOf,
  money,
  PAGE,
  rule,
  write,
  type Pdf,
} from '../../branding/pdf-kit.js';

const { neutral } = colors;
type Ramp = AccentPalette['ramp'];
const WIDTH = PAGE.right - PAGE.left;
const PAPER = '#ffffff';
/** Une couleur par part retirée du salaire, la même dans la barre et dans les montants ; le net prend celle de l'école. */
const PARTS = {
  Cotisations: neutral[700],
  Impôts: neutral[500],
  Retenues: neutral[400],
};

/** Qui est payé, et combien : les deux informations cherchées en premier. */
function drawHero(pdf: Pdf, ramp: Ramp, slip: Payslip, y: number): number {
  const facts = `${slip.jobTitle}\nMatricule ${slip.number}\n${slip.contractType}, contrat ${slip.contractReference}\nType de paie : ${slip.payMode.toLowerCase()}`;
  const nameStyle = { font: 'title', size: 21 } as const;
  const factsStyle = { size: 9.5, color: neutral[800] };
  const nameHeight = heightOf(pdf, slip.name, 255, nameStyle);
  const height = Math.max(
    104,
    nameHeight + heightOf(pdf, facts, 255, factsStyle) + 34,
  );
  box(pdf, PAGE.left, y, WIDTH, height, ramp[100], ramp[300]);
  write(pdf, slip.name, PAGE.left + 18, y + 14, 255, nameStyle);
  write(pdf, facts, PAGE.left + 18, y + 18 + nameHeight, 255, factsStyle);
  const x = PAGE.left + 285;
  const width = WIDTH - 285 - 18;
  pdf
    .moveTo(x - 6, y + 16)
    .lineTo(x - 6, y + height - 16)
    .lineWidth(0.6)
    .strokeColor(ramp[300])
    .stroke();
  const middle = y + height / 2;
  write(pdf, 'Net à payer', x, middle - 32, width, {
    size: 10.5,
    color: ramp[800],
    align: 'right',
  });
  write(pdf, money(slip.net), x, middle - 18, width, {
    font: 'title',
    size: 31,
    color: ramp[800],
    align: 'right',
  });
  return y + height + 20;
}

/** Du brut au net : une barre proportionnelle, puis chaque part avec son montant. */
function drawBreakdown(pdf: Pdf, ramp: Ramp, slip: Payslip, y: number): number {
  const { withheld, net } = payBreakdown(slip);
  if (!withheld.length || net.share <= 0 || net.share > 100) return y;
  write(pdf, 'Du brut au net', PAGE.left, y, 300, { font: 'title', size: 16 });
  write(
    pdf,
    `Salaire brut : ${money(slip.gross)}`,
    PAGE.right - 250,
    y + 4,
    250,
    { font: 'strong', align: 'right' },
  );
  const top = y + 26;
  const parts = [
    {
      label: 'Net à payer',
      amount: net.amount,
      share: net.share,
      color: ramp[500],
    },
    ...withheld.map((part) => ({ ...part, color: PARTS[part.label] })),
  ];
  pdf.save().roundedRect(PAGE.left, top, WIDTH, 14, 4).clip();
  let x = PAGE.left;
  for (const [index, part] of parts.entries()) {
    const width =
      index === parts.length - 1 ? PAGE.right - x : (WIDTH * part.share) / 100;
    pdf.rect(x, top, width, 14).fill(part.color);
    if (index) pdf.rect(x, top, 1.2, 14).fill(PAPER);
    x += width;
  }
  pdf.restore();
  const column = WIDTH / parts.length;
  parts.forEach((part, index) => {
    const left = PAGE.left + index * column;
    pdf.roundedRect(left, top + 25, 8, 8, 2).fill(part.color);
    write(pdf, part.label, left + 13, top + 23, column - 16, {
      size: 8.5,
      color: neutral[700],
    });
    write(pdf, money(part.amount), left + 13, top + 35, column - 16, {
      font: 'strong',
      size: 10,
    });
  });
  return top + 66;
}

/** Détail par groupe : l'intitulé, le calcul en clair, le montant. Une liste trop longue continue sur la page suivante. */
function drawDetails(
  pdf: Pdf,
  brand: DocumentBrand,
  slip: Payslip,
  start: number,
): void {
  const { ramp } = brand.palette;
  let y = start;
  const labelWidth = WIDTH - 130;
  const detailStyle = { size: 8, color: neutral[700] };
  const room = (height: number) => {
    if (y + height <= PAGE.bottom - 30) return;
    pdf.addPage({ size: 'A4', margin: 0 });
    write(
      pdf,
      `${slip.name}, ${monthLabel(slip.month)} (suite)`,
      PAGE.left,
      34,
      WIDTH,
      { size: 8.5, color: neutral[700] },
    );
    y = 58;
  };
  for (const group of PAY_LINE_GROUPS) {
    const lines = slip.lines.filter((line) => line.group === group);
    if (!lines.length) continue;
    room(60);
    write(pdf, group, PAGE.left, y, 250, { font: 'title', size: 16 });
    write(
      pdf,
      money(sumMoney(lines.map((line) => line.amount))),
      PAGE.right - 150,
      y + 4,
      150,
      { font: 'strong', align: 'right' },
    );
    y += 23;
    rule(pdf, y, PAGE.left, PAGE.right, ramp[400]);
    for (const line of lines) {
      const detail = payLineDetail(line);
      const height =
        heightOf(pdf, line.label, labelWidth) +
        (detail ? heightOf(pdf, detail, labelWidth, detailStyle) + 1 : 0) +
        11;
      room(height);
      write(pdf, money(line.amount), PAGE.right - 120, y + 5.5, 120, {
        align: 'right',
      });
      const end = write(pdf, line.label, PAGE.left, y + 5.5, labelWidth);
      if (detail)
        write(pdf, detail, PAGE.left, end + 1, labelWidth, detailStyle);
      y += height;
      rule(pdf, y);
    }
    y += 14;
  }
  if (/[1-9]/.test(slip.employer)) {
    const text = `En plus de ce salaire, l’établissement verse ${money(slip.employer)} de cotisations. Ce montant n’est pas retiré de la paie.`;
    const height = heightOf(pdf, text, WIDTH - 32, { size: 9 }) + 20;
    room(height);
    box(pdf, PAGE.left, y, WIDTH, height, neutral[100], neutral[300]);
    write(pdf, text, PAGE.left + 16, y + 10, WIDTH - 32, {
      size: 9,
      color: neutral[800],
    });
    y += height + 14;
  }
  const signature = signatureHeight(brand);
  if (!signature) return;
  room(signature);
  drawSignature(pdf, brand, y);
}

/** Dessine un bulletin complet, sur une page A4 (ou plus si les rubriques sont nombreuses). */
export function drawPayslip(
  pdf: Pdf,
  brand: DocumentBrand,
  closedAt: Date,
  slip: Payslip,
): void {
  const { ramp } = brand.palette;
  pdf.addPage({ size: 'A4', margin: 0 });
  const first = pdf.bufferedPageRange().count - 1;
  const header = drawPayslipHeader(pdf, brand, closedAt, slip);
  const hero = drawHero(pdf, ramp, slip, header);
  drawDetails(pdf, brand, slip, drawBreakdown(pdf, ramp, slip, hero));
  const pages = pdf.bufferedPageRange().count - first;
  const style = { size: 8, color: neutral[700] };
  for (let page = 0; page < pages; page++) {
    pdf.switchToPage(first + page);
    rule(pdf, PAGE.bottom);
    const text = [`${brand.name} · ${slip.reference}`, brand.footer];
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
