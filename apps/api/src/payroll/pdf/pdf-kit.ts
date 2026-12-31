import { colors } from '@sge/design-tokens';
import { formatMoney } from '@sge/shared';
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';

/* Outils de dessin des documents PDF : polices de Scovia, texte et formes, en points sur une page A4. */

export type Pdf = InstanceType<typeof PDFDocument>;
export const PAGE = { width: 595.28, left: 44, right: 551.28, bottom: 792 };

const require = createRequire(import.meta.url);
const FONTS = {
  title:
    '@expo-google-fonts/cormorant-garamond/600SemiBold/CormorantGaramond_600SemiBold.ttf',
  body: '@expo-google-fonts/lora/400Regular/Lora_400Regular.ttf',
  strong: '@expo-google-fonts/lora/600SemiBold/Lora_600SemiBold.ttf',
};

export function createPdf(title: string, author: string): Pdf {
  const pdf = new PDFDocument({
    autoFirstPage: false,
    bufferPages: true,
    info: { Title: title, Author: author },
  });
  for (const [name, path] of Object.entries(FONTS))
    pdf.registerFont(name, require.resolve(path));
  return pdf;
}

/** Les espaces fines n'existent pas dans les polices : on les remplace par une espace insécable. */
const clean = (value: string) => value.replace(/[\u202f\u2009]/g, '\u00a0');
export const money = (amount: string) => clean(formatMoney(amount));

export interface TextStyle {
  font?: keyof typeof FONTS;
  size?: number;
  color?: string;
  align?: 'left' | 'right' | 'center';
  spacing?: number;
}
const apply = (pdf: Pdf, style: TextStyle) =>
  pdf
    .font(style.font ?? 'body')
    .fontSize(style.size ?? 9.5)
    .fillColor(style.color ?? colors.text);
const options = (value: string, style: TextStyle, width: number) => ({
  width,
  align: style.align ?? ('left' as const),
  characterSpacing: style.spacing ?? 0,
  // Chiffres alignés sur la ligne, et de même largeur pour les montants (ce réglage élargit aussi les espaces d'un texte).
  features: [
    'lnum',
    'kern',
    ...(/^-?\d/.test(value) ? ['tnum'] : []),
  ] as PDFKit.Mixins.OpenTypeFeatures[],
});

/** Écrit un texte et renvoie l'ordonnée de sa fin. */
export function write(
  pdf: Pdf,
  value: string,
  x: number,
  y: number,
  width: number,
  style: TextStyle = {},
): number {
  apply(pdf, style).text(clean(value), x, y, options(value, style, width));
  return pdf.y;
}
export function heightOf(
  pdf: Pdf,
  value: string,
  width: number,
  style: TextStyle = {},
): number {
  return apply(pdf, style).heightOfString(
    clean(value),
    options(value, style, width),
  );
}

export const box = (
  pdf: Pdf,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  stroke = fill,
) =>
  pdf
    .lineWidth(0.8)
    .roundedRect(x, y, width, height, 7)
    .fillAndStroke(fill, stroke);
export const rule = (
  pdf: Pdf,
  y: number,
  x = PAGE.left,
  right = PAGE.right,
  color: string = colors.neutral[300],
) =>
  pdf.moveTo(x, y).lineTo(right, y).lineWidth(0.6).strokeColor(color).stroke();
