/** Lecture et écriture génériques d'un fichier CSV (Excel, LibreOffice), sans règle métier. */

/** Séparateur d'un fichier, d'après sa première ligne : « ; » (Excel en français), tabulation ou « , ». */
function separatorOf(text: string): string {
  const header = text.split(/\r?\n/, 1)[0] ?? '';
  return header.includes(';') ? ';' : header.includes('\t') ? '\t' : ',';
}

export interface CsvLine {
  /** Numéro de la ligne dans le fichier (la première porte le numéro 1). */
  line: number;
  cells: string[];
}

/** Découpe un CSV en lignes non vides ; guillemets doublés et retours à la ligne entre guillemets compris. */
export function readCsv(source: string): CsvLine[] {
  const text = source.replace(/^\ufeff/, '').replace(/^(\s*\r?\n)+/, '');
  const skipped = source.slice(0, source.length - text.length).split('\n').length - 1;
  const separator = separatorOf(text);
  const lines: CsvLine[] = [];
  let line = skipped + 1;
  let start = line;
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    // L'apostrophe ajoutée à l'export devant une formule n'appartient pas à la valeur.
    cells.push(cell.trim().replace(/^'(?=[=+\-@])/, ''));
    cell = '';
  };
  const endLine = () => {
    endCell();
    if (cells.some(Boolean)) lines.push({ line: start, cells });
    cells = [];
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    if (char === '\n') line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index++;
      } else quoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = '';
      quoted = true;
    } else if (char === separator) endCell();
    else if (char === '\n') {
      endLine();
      start = line;
    } else if (char !== '\r') cell += char;
  }
  endLine();
  return lines;
}

/** Cellule CSV : guillemets si besoin, et jamais interprétée comme une formule par un tableur. */
export function csvCell(value: string | null): string {
  const raw = value ?? '';
  const isPhone = /^\+\d+$/.test(raw);
  const safe = /^[=+\-@\t\r]/.test(raw) && !isPhone ? `'${raw}` : raw;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Texte d'un fichier CSV : UTF-8, sinon l'encodage qu'Excel utilise encore sous Windows. */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Compare deux libellés sans tenir compte des accents, des majuscules ni des espaces en trop. */
export const sameKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
