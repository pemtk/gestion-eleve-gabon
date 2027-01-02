import type { Payslip } from '@sge/shared';
import type { DocumentBrand } from '../../branding/document-brand.js';
import { createPdf } from '../../branding/pdf-kit.js';
import { drawPayslip } from './payslip-page.js';

/** Un ou plusieurs bulletins réunis dans un même fichier PDF. */
export function payslipsPdf(
  brand: DocumentBrand,
  closedAt: Date,
  slips: Payslip[],
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = createPdf('Bulletin de paie', brand.name);
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    for (const slip of slips) drawPayslip(pdf, brand, closedAt, slip);
    pdf.end();
  });
}
