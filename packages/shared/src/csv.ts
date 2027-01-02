import { csvCell, readCsv, sameKey } from './csv-table.js';
import { importDate } from './staff-import-check.js';
import { todayIso } from './format.js';
import { CONTACT_RELATIONS, SEXES, type ContactRelation, type NewStudent } from './students.js';
import { isPhoneValid, normalizePhone } from './validation.js';

/* Import d'élèves (§7.5) : colonnes du fichier, lecture, contrôle ligne par ligne et réécriture après correction. */

/** Colonnes reconnues. Seuls le nom, le prénom et la classe sont obligatoires : un élève peut ne pas avoir de téléphone. */
export const STUDENT_IMPORT_COLUMNS = [
  { key: 'nom', label: 'nom', required: true },
  { key: 'prenom', label: 'prénom', required: true },
  { key: 'classe', label: 'classe', required: true },
  { key: 'phone', label: 'téléphone', hint: 'Celui de l’élève, s’il en a un' },
  { key: 'matricule', label: 'matricule', hint: 'Vide : numéro automatique' },
  { key: 'sexe', label: 'sexe', hint: 'F ou M' },
  { key: 'naissance', label: 'date de naissance', hint: 'JJ/MM/AAAA' },
  { key: 'lieu', label: 'lieu de naissance' },
  { key: 'contact', label: 'parent', hint: 'Nom de la personne à joindre' },
  { key: 'lien', label: 'lien', hint: 'Père, mère, tuteur, tutrice ou autre' },
  { key: 'telContact', label: 'téléphone du parent', hint: 'Peut servir à plusieurs enfants' },
] as const;

export type StudentImportField = (typeof STUDENT_IMPORT_COLUMNS)[number]['key'];
/** Une ligne telle qu'elle est écrite dans le fichier : que du texte. */
export type CsvStudentRow = { line: number; error?: string } & Record<StudentImportField, string>;
type RowCells = Pick<CsvStudentRow, 'nom' | 'prenom' | 'classe'> &
  Partial<Record<StudentImportField, string>>;

export const STUDENT_CSV_HEADER = STUDENT_IMPORT_COLUMNS.map(({ label }) => label).join(';');

const sexOf = (raw: string) => {
  const key = sameKey(raw);
  if (!key) return '';
  if (['f', 'feminin', 'fille'].includes(key)) return 'F';
  if (['m', 'masculin', 'garcon', 'g'].includes(key)) return 'M';
  return undefined;
};
const relationOf = (raw: string): ContactRelation | undefined =>
  raw.trim() ? CONTACT_RELATIONS.find((relation) => sameKey(relation) === sameKey(raw)) : 'Autre';

/** Premier problème d'une ligne, ou rien si elle peut être importée. */
export function validateStudentRow(row: RowCells, knownClasses: string[]): string | undefined {
  if (!row.nom.trim()) return 'Nom manquant';
  if (!row.prenom.trim()) return 'Prénom manquant';
  if (row.phone?.trim() && !isPhoneValid(row.phone)) return 'Numéro invalide';
  if (!knownClasses.some((name) => sameKey(name) === sameKey(row.classe))) return 'Classe inconnue';
  if (sexOf(row.sexe ?? '') === undefined) return 'Sexe : écrivez F ou M';
  const birth = importDate(row.naissance ?? '');
  if (birth === undefined) return 'Date de naissance : écrivez JJ/MM/AAAA';
  if (birth && birth >= todayIso()) return 'Date de naissance : elle est à venir';
  const contact = row.contact?.trim();
  const contactPhone = row.telContact?.trim();
  if (contact && !contactPhone) return 'Téléphone du parent manquant';
  if (contactPhone && !contact) return 'Nom du parent manquant';
  if (contactPhone && !isPhoneValid(contactPhone)) return 'Téléphone du parent invalide';
  if (contact && !relationOf(row.lien ?? '')) return 'Lien inconnu';
  return undefined;
}

/** Fiche à créer à partir d'une ligne déjà contrôlée. */
export function studentOfRow(row: CsvStudentRow, classId: string): NewStudent {
  return {
    lastName: row.nom,
    firstName: row.prenom,
    classId,
    phone: row.phone,
    number: row.matricule,
    sex: (sexOf(row.sexe) ?? '') as '' | keyof typeof SEXES,
    birthDate: importDate(row.naissance) ?? '',
    birthPlace: row.lieu,
    contacts: row.contact
      ? [{ name: row.contact, relation: relationOf(row.lien) ?? 'Autre', phone: row.telContact }]
      : [],
  };
}

/** Reconstruit un CSV propre à partir des lignes (après corrections en ligne). */
export function buildStudentCsv(rows: RowCells[]): string {
  return [
    STUDENT_CSV_HEADER,
    ...rows.map((row) =>
      STUDENT_IMPORT_COLUMNS.map(({ key }) => csvCell(row[key] ?? '')).join(';'),
    ),
  ].join('\n');
}

export function parseStudentCsv(
  text: string,
  knownClasses: string[],
): { rows: CsvStudentRow[]; missingColumns: string[] } {
  const [header, ...lines] = readCsv(text);
  const titles = (header?.cells ?? []).map(sameKey);
  const position = new Map(
    STUDENT_IMPORT_COLUMNS.map(({ key, label }) => [key, titles.indexOf(sameKey(label))]),
  );
  const missingColumns = STUDENT_IMPORT_COLUMNS.filter(
    (column) => 'required' in column && position.get(column.key)! < 0,
  ).map(({ label }) => label);
  if (missingColumns.length) return { rows: [], missingColumns };

  // Un numéro d'élève = un compte, un matricule = un élève : deux lignes ne peuvent pas les partager.
  const phones = new Set<string>();
  const numbers = new Set<string>();
  const rows = lines.map(({ line, cells }): CsvStudentRow => {
    const values = Object.fromEntries(
      STUDENT_IMPORT_COLUMNS.map(({ key }) => [key, cells[position.get(key)!] ?? '']),
    ) as Record<StudentImportField, string>;
    const row: CsvStudentRow = { line, ...values };
    const error = validateStudentRow(row, knownClasses);
    if (error) return { ...row, error };
    const phone = row.phone && normalizePhone(row.phone);
    if (phone && phones.has(phone)) return { ...row, error: 'Numéro en double dans le fichier' };
    if (row.matricule && numbers.has(row.matricule))
      return { ...row, error: 'Matricule en double dans le fichier' };
    phones.add(phone);
    numbers.add(row.matricule);
    return row;
  });
  return { rows, missingColumns: [] };
}
