import type { Payslip } from '@sge/shared';
import { createPdf } from './pdf-kit.js';
import { drawPayslip } from './payslip-page.js';

/** Un ou plusieurs bulletins réunis dans un même fichier PDF. */
export function payslipsPdf(
  school: string,
  closedAt: Date,
  slips: Payslip[],
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = createPdf('Bulletin de paie', school);
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    for (const slip of slips) drawPayslip(pdf, { school, closedAt }, slip);
    pdf.end();
  });
}
