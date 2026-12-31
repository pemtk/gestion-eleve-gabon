import { strToU8, zipSync } from 'fflate';
import type { ReportColumnType, ReportValue, StaffReport } from '@sge/shared';

/* Classeur Excel minimal : une feuille, de vrais nombres et de vraies dates, une ligne d'en-tête figée. */

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const SHEETS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
/** Lignes avant l'en-tête du tableau : titre, école, période, vide. */
const HEADER_ROW = 5;

/** Styles : ordinaire et en gras (ligne de total), par type de colonne ; voir `STYLES`. */
const STYLE: Record<ReportColumnType, { cell: number; total: number }> = {
  text: { cell: 0, total: 1 },
  number: { cell: 2, total: 5 },
  money: { cell: 3, total: 6 },
  date: { cell: 4, total: 1 },
};
const xf = (format: number, font: number) =>
  `<xf numFmtId="${format}" fontId="${font}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`;
const STYLES = `${XML}<styleSheet xmlns="${SHEETS}"><numFmts count="2"><numFmt numFmtId="165" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">${xf(0, 0)}${xf(0, 1)}${xf(0, 0)}${xf(165, 0)}${xf(166, 0)}${xf(0, 1)}${xf(165, 1)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const escape = (value: string) =>
  value
    // Caractères de contrôle interdits en XML.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Numéro de colonne (0…) → lettre (A, B… AA). */
const letter = (index: number): string =>
  (index >= 26 ? letter(Math.floor(index / 26) - 1) : '') +
  String.fromCharCode(65 + (index % 26));
/** Jour Excel : nombre de jours depuis le 30 décembre 1899. */
const serial = (isoDate: string) =>
  (Date.parse(`${isoDate}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000;

const textCell = (ref: string, value: string, style: number) =>
  `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;

function cell(
  ref: string,
  value: ReportValue,
  type: ReportColumnType,
  total: boolean,
): string {
  if (value === null) return '';
  const style = STYLE[type][total ? 'total' : 'cell'];
  if (type === 'number' || type === 'money')
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  if (type === 'date' && !total)
    return `<c r="${ref}" s="${style}"><v>${serial(String(value))}</v></c>`;
  return textCell(ref, String(value), style);
}

function sheet(report: StaffReport): string {
  const { columns } = report;
  const line = (row: ReportValue[], number: number, total = false) =>
    `<row r="${number}">${row.map((value, i) => cell(`${letter(i)}${number}`, value, columns[i]!.type, total)).join('')}</row>`;
  const top = [report.title, report.school, report.scope].map(
    (value, i) =>
      `<row r="${i + 1}">${textCell(`A${i + 1}`, value, i === 0 ? 1 : 0)}</row>`,
  );
  const head = `<row r="${HEADER_ROW}">${columns.map((column, i) => textCell(`${letter(i)}${HEADER_ROW}`, column.label, 1)).join('')}</row>`;
  const body = report.rows.map((row, i) => line(row, HEADER_ROW + 1 + i));
  const end = report.totals
    ? line(report.totals, HEADER_ROW + 1 + report.rows.length, true)
    : '';
  const widths = columns.map((column, i) => {
    const longest = Math.max(
      column.label.length,
      ...report.rows.map((row) => String(row[i] ?? '').length),
    );
    return `<col min="${i + 1}" max="${i + 1}" width="${Math.min(45, Math.max(12, longest + 3))}" customWidth="1"/>`;
  });
  return `${XML}<worksheet xmlns="${SHEETS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${HEADER_ROW}" topLeftCell="A${HEADER_ROW + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.join('')}</cols><sheetData>${[...top, head, ...body, end].join('')}</sheetData></worksheet>`;
}

export function reportXlsx(report: StaffReport): Buffer {
  const type = (part: string, name: string) =>
    `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${name}+xml"/>`;
  const link = (id: string, name: string, target: string) =>
    `<Relationship Id="${id}" Type="${OFFICE}/${name}" Target="${target}"/>`;
  const relations = (links: string) =>
    `${XML}<Relationships xmlns="${PACKAGE}/relationships">${links}</Relationships>`;
  const parts = {
    '[Content_Types].xml': `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type('/xl/workbook.xml', 'sheet.main')}${type('/xl/worksheets/sheet1.xml', 'worksheet')}${type('/xl/styles.xml', 'styles')}</Types>`,
    '_rels/.rels': relations(link('rId1', 'officeDocument', 'xl/workbook.xml')),
    'xl/workbook.xml': `${XML}<workbook xmlns="${SHEETS}" xmlns:r="${OFFICE}"><sheets><sheet name="${escape(report.title.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relations(
      link('rId1', 'worksheet', 'worksheets/sheet1.xml') +
        link('rId2', 'styles', 'styles.xml'),
    ),
    'xl/worksheets/sheet1.xml': sheet(report),
    'xl/styles.xml': STYLES,
  };
  return Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries(parts).map(([name, xml]) => [name, strToU8(xml)]),
      ),
    ),
  );
}
