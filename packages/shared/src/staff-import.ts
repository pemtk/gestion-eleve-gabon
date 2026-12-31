import { z } from 'zod';
import { csvCell, readCsv, sameKey } from './csv-table.js';

/** Import du personnel : colonnes du fichier, lecture et formes échangées avec l'API. */
export const STAFF_IMPORT_MAX_ROWS = 500;

interface ImportColumn {
  key: string;
  label: string;
  required?: boolean;
  hint?: string;
  /** Autres titres acceptés, dont ceux de l'export de la liste du personnel. */
  aliases?: readonly string[];
}

export const STAFF_IMPORT_COLUMNS = [
  { key: 'lastName', label: 'Nom', required: true, aliases: ['Nom de famille'] },
  { key: 'firstName', label: 'Prénom', required: true, aliases: ['Prénoms', 'Prénom(s)'] },
  { key: 'category', label: 'Catégorie', required: true },
  { key: 'jobTitle', label: 'Fonction', required: true, aliases: ['Poste'] },
  { key: 'number', label: 'Matricule', hint: 'Vide : numéro automatique' },
  { key: 'campus', label: 'Campus', hint: 'Nom déjà créé dans Scovia' },
  { key: 'department', label: 'Département', hint: 'Nom déjà créé dans Scovia' },
  {
    key: 'hiredOn',
    label: 'Date de recrutement',
    hint: 'JJ/MM/AAAA',
    aliases: ['Recrutement', 'Date d’embauche'],
  },
  { key: 'phone', label: 'Téléphone', aliases: ['Tél', 'Tél.', 'Numéro de téléphone'] },
  { key: 'email', label: 'E-mail', aliases: ['Email', 'Mail', 'Adresse e-mail'] },
  { key: 'birthDate', label: 'Date de naissance', hint: 'JJ/MM/AAAA' },
  { key: 'nationality', label: 'Nationalité' },
  { key: 'address', label: 'Adresse' },
  { key: 'emergencyName', label: 'Personne à prévenir' },
  { key: 'emergencyPhone', label: 'Téléphone à prévenir' },
] as const satisfies readonly ImportColumn[];

export type StaffImportField = (typeof STAFF_IMPORT_COLUMNS)[number]['key'];
/** Une ligne telle qu'elle est écrite dans le fichier : que du texte, contrôlé ensuite par l'API. */
export type StaffImportRow = { line: number } & Record<StaffImportField, string>;

const cell = z.string().max(500).default('');
export const staffImportSchema = z.object({
  rows: z
    .array(
      z.object({
        line: z.number().int().min(1),
        ...(Object.fromEntries(STAFF_IMPORT_COLUMNS.map(({ key }) => [key, cell])) as Record<
          StaffImportField,
          typeof cell
        >),
      }),
    )
    .min(1, 'Le fichier ne contient aucune ligne.')
    .max(STAFF_IMPORT_MAX_ROWS, `${STAFF_IMPORT_MAX_ROWS} personnes au maximum par fichier.`),
});

export interface StaffImportError {
  line: number;
  message: string;
}
export interface StaffImportCheck {
  errors: StaffImportError[];
}
/** Si une ligne envoyée est en erreur, rien n'est enregistré : `created` vaut 0 et `errors` dit pourquoi. */
export interface StaffImportResult extends StaffImportCheck {
  created: number;
  /** Dossiers reliés au compte enseignant qui porte le même numéro de téléphone. */
  linked: number;
}

/** Lit le fichier : lignes, colonnes obligatoires absentes et colonnes que Scovia ne reprend pas. */
export function parseStaffCsv(text: string): {
  rows: StaffImportRow[];
  missingColumns: string[];
  ignoredColumns: string[];
} {
  const [header, ...lines] = readCsv(text);
  const titles = (header?.cells ?? []).map(sameKey);
  const positions = STAFF_IMPORT_COLUMNS.map((column: ImportColumn) => {
    const names = [column.label, ...(column.aliases ?? [])].map(sameKey);
    return titles.findIndex((title) => names.includes(title));
  });
  return {
    missingColumns: STAFF_IMPORT_COLUMNS.filter(
      (column: ImportColumn, index) => column.required && positions[index]! < 0,
    ).map((column) => column.label),
    ignoredColumns: (header?.cells ?? []).filter(
      (title, index) => title && !positions.includes(index),
    ),
    rows: lines.map(({ line, cells }) => ({
      line,
      ...(Object.fromEntries(
        STAFF_IMPORT_COLUMNS.map(({ key }, index) => [key, cells[positions[index]!] ?? '']),
      ) as Record<StaffImportField, string>),
    })),
  };
}

/** Fichier au format du modèle ; sans ligne, c'est le modèle lui-même. */
export function buildStaffCsv(rows: StaffImportRow[] = []): string {
  return [
    STAFF_IMPORT_COLUMNS.map((column) => column.label),
    ...rows.map((row) => STAFF_IMPORT_COLUMNS.map(({ key }) => row[key])),
  ]
    .map((cells) => cells.map(csvCell).join(';'))
    .join('\r\n');
}
