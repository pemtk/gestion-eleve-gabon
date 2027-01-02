import { colors } from '@sge/design-tokens';
import {
  longDate,
  toCents,
  type FeePayment,
  type FeeStatement,
} from '@sge/shared';
import type { DocumentBrand } from '../branding/document-brand.js';
import {
  box,
  createPdf,
  money,
  PAGE,
  rule,
  write,
  type Pdf,
} from '../branding/pdf-kit.js';
import { drawSignature } from '../branding/pdf-signature.js';

interface Receipt {
  payment: FeePayment;
  student: FeeStatement['student'];
  /** Reste dû juste après ce versement. */
  leftAfter: string;
}
const WIDTH = PAGE.right - PAGE.left;
const { neutral } = colors;
const fullDate = (iso: string) => longDate(new Date(`${iso}T12:00:00`));

/** Bandeau : logo et école à gauche, numéro du reçu à droite. */
function drawHeader(pdf: Pdf, brand: DocumentBrand, payment: FeePayment) {
  const { ramp } = brand.palette;
  pdf.rect(0, 0, PAGE.width, 7).fill(ramp[500]);
  let left = PAGE.left;
  if (brand.logo) {
    pdf.image(brand.logo, left, 28, { fit: [70, 50], valign: 'center' });
    left += 84;
  }
  const end = write(pdf, brand.name, left, 30, 260, {
    font: 'strong',
    size: 12,
  });
  const bottom = write(pdf, brand.lines.join('\n'), left, end + 3, 260, {
    size: 8.5,
    color: neutral[700],
  });
  const right = { align: 'right' } as const;
  write(pdf, 'REÇU', PAGE.right - 200, 30, 200, {
    ...right,
    size: 8.5,
    color: ramp[700],
    spacing: 1.4,
  });
  write(pdf, payment.receipt, PAGE.right - 200, 42, 200, {
    ...right,
    font: 'title',
    size: 25,
  });
  return Math.max(92, bottom + 12);
}

/** Reçu d'un versement de scolarité, sur la moitié haute d'une page A4. */
function drawReceipt(
  pdf: Pdf,
  brand: DocumentBrand,
  { payment, student, leftAfter }: Receipt,
) {
  const { ramp } = brand.palette;
  pdf.addPage({ size: 'A4', margin: 0 });
  let y = drawHeader(pdf, brand, payment);
  box(pdf, PAGE.left, y, WIDTH, 62, ramp[100], ramp[300]);
  write(pdf, 'Somme reçue', PAGE.left + 16, y + 24, 150, {
    size: 10.5,
    color: ramp[800],
  });
  write(pdf, money(payment.amount), PAGE.left + 170, y + 13, WIDTH - 186, {
    font: 'title',
    size: 29,
    color: ramp[800],
    align: 'right',
  });
  y += 76;
  const facts = [
    ['Élève', `${student.name}, ${student.className}`],
    ['Matricule', student.number],
    ['Motif', 'Frais de scolarité'],
    ['Reçu de', payment.payer],
    ['Date', fullDate(payment.paidOn)],
    [
      'Mode',
      [payment.method, payment.reference].filter(Boolean).join(', réf. '),
    ],
    [
      'Reste à payer',
      toCents(leftAfter) ? money(leftAfter) : 'Rien, tout est réglé',
    ],
  ].filter(([, value]) => value) as [string, string][];
  for (const [label, value] of facts) {
    write(pdf, label, PAGE.left, y, 130, { color: neutral[700] });
    const end = write(pdf, value, PAGE.left + 140, y, WIDTH - 140, {
      font: 'strong',
    });
    y = end + 4;
    rule(pdf, y);
    y += 6;
  }
  if (payment.cancelledAt)
    y = write(
      pdf,
      `REÇU ANNULÉ : ${payment.cancelReason}`,
      PAGE.left,
      y + 6,
      WIDTH,
      { font: 'strong', size: 13, color: ramp[800] },
    );
  else drawSignature(pdf, brand, y + 10);
}

export function feeReceiptPdf(
  brand: DocumentBrand,
  receipt: Receipt,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = createPdf(`Reçu ${receipt.payment.receipt}`, brand.name);
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    drawReceipt(pdf, brand, receipt);
    pdf.end();
  });
}
