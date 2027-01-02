import { colors } from '@sge/design-tokens';
import { longDate, monthLabel, todayIso, type Payslip } from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import { PAGE, write, type Pdf } from '../../branding/pdf-kit.js';

const LOGO = { width: 74, height: 54 };
const RIGHT = 230;
const { neutral } = colors;

const capital = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

/** En-tête d'un bulletin : logo, mois, puis l'établissement, ses coordonnées et la référence. Renvoie l'ordonnée de sa fin. */
export function drawPayslipHeader(
  pdf: Pdf,
  brand: DocumentBrand,
  closedAt: Date,
  slip: Payslip,
): number {
  const { ramp } = brand.palette;
  pdf.rect(0, 0, PAGE.width, 7).fill(ramp[500]);
  let left = PAGE.left;
  if (brand.logo) {
    pdf.image(brand.logo, left, 32, {
      fit: [LOGO.width, LOGO.height],
      valign: 'center',
    });
    left += LOGO.width + 14;
  }
  const right = PAGE.right - RIGHT;
  const width = right - left - 10;
  write(pdf, 'BULLETIN DE PAIE', left, 36, width, {
    size: 8.5,
    color: ramp[700],
    spacing: 1.4,
  });
  const title = write(pdf, capital(monthLabel(slip.month)), left, 48, width, {
    font: 'title',
    size: brand.logo ? 26 : 30,
  });
  const end = write(pdf, brand.name, right, 38, RIGHT, {
    font: 'strong',
    size: 12,
    align: 'right',
  });
  const details = [
    ...brand.lines,
    `Établi le ${longDate(new Date(`${todayIso(closedAt)}T12:00:00`))}`,
    `Référence ${slip.reference}`,
  ];
  const bottom = write(pdf, details.join('\n'), right, end + 3, RIGHT, {
    size: 8.5,
    color: neutral[700],
    align: 'right',
  });
  return Math.max(100, title + 8, bottom + 14);
}
