import {
  formatMoney,
  longDate,
  monthLabel,
  PAY_LINE_GROUPS,
  todayIso,
  type Payslip,
} from '@sge/shared';
import PDFDocument from 'pdfkit';

const LEFT = 48;
const RIGHT = 547;
const INK = '#1f1f1f';
const SOFT = '#666666';
const RULE = '#bbbbbb';
const COLUMNS = { base: 270, rate: 370, amount: 445 };

type Pdf = InstanceType<typeof PDFDocument>;

const text = (
  pdf: Pdf,
  value: string,
  x: number,
  y: number,
  options: {
    size?: number;
    bold?: boolean;
    soft?: boolean;
    right?: number;
  } = {},
) =>
  pdf
    .font(options.bold ? 'Helvetica-Bold' : 'Helvetica')
    .fontSize(options.size ?? 9.5)
    .fillColor(options.soft ? SOFT : INK)
    .text(value, x, y, {
      width: (options.right ?? RIGHT) - x,
      align: options.right ? 'right' : 'left',
      lineBreak: true,
    });
const rule = (pdf: Pdf, y: number) =>
  pdf
    .moveTo(LEFT, y)
    .lineTo(RIGHT, y)
    .lineWidth(0.7)
    .strokeColor(RULE)
    .stroke();

/** Une page par bulletin, au format A4 ; une liste de rubriques trop longue continue sur la page suivante. */
function drawSlip(pdf: Pdf, school: string, closedAt: Date, slip: Payslip) {
  pdf.addPage({ size: 'A4', margin: LEFT });
  text(pdf, school, LEFT, 48, { size: 15, bold: true, right: undefined });
  text(pdf, 'Bulletin de paie', LEFT, 84, { size: 20, bold: true });
  text(pdf, monthLabel(slip.month), LEFT, 110, { size: 12 });
  text(pdf, `Référence ${slip.reference}`, 330, 90, {
    right: RIGHT,
    soft: true,
  });
  text(
    pdf,
    `Établi le ${longDate(new Date(`${todayIso(closedAt)}T12:00:00`))}`,
    330,
    104,
    {
      right: RIGHT,
      soft: true,
    },
  );
  rule(pdf, 134);
  const facts: [string, string][] = [
    ['Nom et prénom', slip.name],
    ['Matricule', slip.number],
    ['Fonction', slip.jobTitle],
    ['Contrat', `${slip.contractType}, ${slip.contractReference}`],
    ['Type de paie', slip.payMode],
  ];
  let y = 146;
  for (const [label, value] of facts) {
    text(pdf, label, LEFT, y, { soft: true });
    text(pdf, value, 150, y);
    y = Math.max(pdf.y, y + 12) + 3;
  }
  y += 8;
  const head = () => {
    text(pdf, 'Rubrique', LEFT, y, { size: 8.5, soft: true });
    text(pdf, 'Base', COLUMNS.base, y, { size: 8.5, soft: true, right: 360 });
    text(pdf, 'Taux ou quantité', COLUMNS.rate, y, {
      size: 8.5,
      soft: true,
      right: 440,
    });
    text(pdf, 'Montant', COLUMNS.amount, y, {
      size: 8.5,
      soft: true,
      right: RIGHT,
    });
    y += 14;
    rule(pdf, y);
    y += 6;
  };
  const room = (height: number) => {
    if (y + height < 780) return;
    pdf.addPage({ size: 'A4', margin: LEFT });
    y = 48;
    head();
  };
  head();
  for (const group of PAY_LINE_GROUPS) {
    const lines = slip.lines.filter((line) => line.group === group);
    if (!lines.length) continue;
    room(34);
    text(pdf, group, LEFT, y, { bold: true });
    y += 15;
    for (const line of lines) {
      room(28);
      const start = y;
      if (line.base)
        text(pdf, formatMoney(line.base), COLUMNS.base, start, { right: 360 });
      if (line.rate) text(pdf, line.rate, COLUMNS.rate, start, { right: 440 });
      text(pdf, formatMoney(line.amount), COLUMNS.amount, start, {
        right: RIGHT,
      });
      pdf
        .font('Helvetica')
        .fontSize(9.5)
        .text(line.label, LEFT, start, { width: 215 });
      y = pdf.y + 4;
    }
    y += 4;
  }
  room(100);
  rule(pdf, y);
  y += 8;
  const total = (label: string, amount: string, bold = false) => {
    text(pdf, label, LEFT, y, { bold, size: bold ? 13 : 9.5 });
    text(pdf, formatMoney(amount), 380, y, {
      bold,
      size: bold ? 13 : 9.5,
      right: RIGHT,
    });
    y += bold ? 22 : 15;
  };
  total('Total brut', slip.gross);
  total('Total des retenues', slip.deductions);
  if (/[1-9]/.test(slip.employer))
    total('Cotisations payées par l’employeur', slip.employer);
  y += 3;
  total('Net à payer', slip.net, true);
}

/** Bulletins au format PDF. */
export function payslipsPdf(
  school: string,
  closedAt: Date,
  slips: Payslip[],
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({
      autoFirstPage: false,
      info: { Title: 'Bulletin de paie', Author: school },
    });
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    for (const slip of slips) drawSlip(pdf, school, closedAt, slip);
    pdf.end();
  });
}
