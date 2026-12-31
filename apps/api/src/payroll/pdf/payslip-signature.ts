import { colors } from '@sge/design-tokens';
import type { DocumentBrand } from '../../branding/document-brand.js';
import { PAGE, write, type Pdf } from './pdf-kit.js';

const WIDTH = 190;
const IMAGE = 52;

/** Place nécessaire à la signature ; zéro si l'école n'en a pas réglé. */
export const signatureHeight = (brand: DocumentBrand): number =>
  brand.signature || brand.signatory
    ? (brand.signature ? IMAGE + 6 : 0) + 44
    : 0;

/** Signature de l'établissement, à droite : fonction, image et nom. */
export function drawSignature(pdf: Pdf, brand: DocumentBrand, y: number): void {
  const x = PAGE.right - WIDTH;
  const style = { align: 'right' } as const;
  let next = write(
    pdf,
    brand.signatoryTitle || 'Pour l’établissement',
    x,
    y,
    WIDTH,
    { ...style, size: 8.5, color: colors.neutral[700] },
  );
  if (brand.signature) {
    pdf.image(brand.signature, x, next + 3, {
      fit: [WIDTH, IMAGE],
      align: 'right',
    });
    next += IMAGE + 6;
  }
  if (brand.signatory)
    write(pdf, brand.signatory, x, next + 2, WIDTH, {
      ...style,
      font: 'strong',
    });
}
