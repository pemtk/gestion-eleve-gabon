import type { ReportCardContent } from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import { createPdf } from '../../branding/pdf-kit.js';
import { drawReportCard } from './report-card-page.js';

export interface PrintableReportCard {
  content: ReportCardContent;
  /** Date de publication ; null = version provisoire. */
  date: Date | null;
}

/** Un ou plusieurs bulletins scolaires réunis dans un même fichier PDF. */
export function reportCardsPdf(
  brand: DocumentBrand,
  cards: PrintableReportCard[],
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = createPdf('Bulletin scolaire', brand.name);
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    for (const card of cards) drawReportCard(pdf, brand, card);
    pdf.end();
  });
}
