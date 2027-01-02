import { colors } from '@sge/design-tokens';
import {
  formatAverage,
  longDate,
  rankLabel,
  todayIso,
  type ReportCardContent,
} from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import {
  box,
  heightOf,
  PAGE,
  write,
  type Pdf,
} from '../../branding/pdf-kit.js';

const LOGO = { width: 74, height: 54 };
const RIGHT = 230;
const WIDTH = PAGE.right - PAGE.left;
const { neutral } = colors;

/** En-tête du bulletin : logo, trimestre, puis l'établissement et l'année. Renvoie l'ordonnée de sa fin. */
export function drawReportCardHeader(
  pdf: Pdf,
  brand: DocumentBrand,
  card: ReportCardContent,
  date: Date | null,
): number {
  const { ramp } = brand.palette;
  pdf.rect(0, 0, PAGE.width, 7).fill(ramp[500]);
  let left = PAGE.left;
  if (brand.logo) {
    pdf.image(brand.logo, left, 28, {
      fit: [LOGO.width, LOGO.height],
      valign: 'center',
    });
    left += LOGO.width + 14;
  }
  const right = PAGE.right - RIGHT;
  const width = right - left - 10;
  write(pdf, 'BULLETIN SCOLAIRE', left, 30, width, {
    size: 8.5,
    color: ramp[700],
    spacing: 1.4,
  });
  const title = write(pdf, card.trimester, left, 42, width, {
    font: 'title',
    size: 25,
  });
  const end = write(pdf, brand.name, right, 30, RIGHT, {
    font: 'strong',
    size: 12,
    align: 'right',
  });
  const issued = date
    ? `Publié le ${longDate(new Date(`${todayIso(date)}T12:00:00`))}`
    : 'Version provisoire, non publiée';
  const details = [...brand.lines, `Année scolaire ${card.year}`, issued].join(
    '\n',
  );
  const bottom = write(pdf, details, right, end + 3, RIGHT, {
    size: 8.5,
    color: neutral[700],
    align: 'right',
  });
  return Math.max(84, title + 6, bottom + 10);
}

/** L'élève à gauche, sa moyenne et son rang à droite : ce que la famille cherche en premier. */
export function drawReportCardHero(
  pdf: Pdf,
  brand: DocumentBrand,
  card: ReportCardContent,
  y: number,
): number {
  const { ramp } = brand.palette;
  const facts = [
    `Classe : ${card.className}`,
    `Matricule : ${card.number}`,
    card.birth && `Naissance : ${card.birth}`,
  ]
    .filter(Boolean)
    .join('\n');
  const nameStyle = { font: 'title', size: 20 } as const;
  const factsStyle = { size: 9, color: neutral[800] };
  const nameHeight = heightOf(pdf, card.student, 270, nameStyle);
  const height = Math.max(
    82,
    nameHeight + heightOf(pdf, facts, 270, factsStyle) + 24,
  );
  box(pdf, PAGE.left, y, WIDTH, height, ramp[100], ramp[300]);
  write(pdf, card.student, PAGE.left + 16, y + 10, 270, nameStyle);
  write(pdf, facts, PAGE.left + 16, y + 13 + nameHeight, 270, factsStyle);
  const x = PAGE.left + 300;
  const width = WIDTH - 300 - 16;
  const style = { align: 'right', color: ramp[800] } as const;
  const middle = y + height / 2;
  write(pdf, 'Moyenne générale', x, middle - 33, width, {
    ...style,
    size: 10,
  });
  write(pdf, `${formatAverage(card.average)} / 20`, x, middle - 21, width, {
    ...style,
    font: 'title',
    size: 27,
  });
  write(
    pdf,
    `${rankLabel(card.rank, card.tied)} sur ${card.ranked}`,
    x,
    middle + 14,
    width,
    { ...style, font: 'strong', size: 10.5 },
  );
  return y + height + 16;
}
