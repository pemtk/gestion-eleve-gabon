import type { CountryCode } from './countries.js';
import { sameKey } from './csv-table.js';
import { STAFF_CATEGORIES, staffInputSchema, type StaffInput } from './staff.js';
import {
  STAFF_IMPORT_COLUMNS,
  type StaffImportError,
  type StaffImportRow,
} from './staff-import.js';
import { normalizePhone, phoneInputSchema } from './validation.js';

interface Named {
  id: string;
  name: string;
}
interface Person {
  number: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  phone: string;
}

/** Ce que l'école contient déjà, pour contrôler un fichier. */
export interface StaffImportContext {
  country: CountryCode;
  today: string;
  /** Campus imposé à un accès limité à un seul site. */
  campusId: string | null;
  campuses: Named[];
  departments: Named[];
  people: Person[];
  /** Comptes enseignants sans dossier, que l'accès peut relier. */
  freeTeachers: { id: string; phone: string }[];
}

/** « 15/09/2024 », « 15-09-2024 » ou « 2024-09-15 » → « 2024-09-15 » ; vide → null ; illisible → undefined. */
export function importDate(raw: string): string | null | undefined {
  const value = raw.trim();
  if (!value) return null;
  const french = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  const iso = french
    ? `${french[3]}-${french[2]!.padStart(2, '0')}-${french[1]!.padStart(2, '0')}`
    : value;
  const date = new Date(`${iso}T00:00:00Z`);
  const exists =
    /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().startsWith(iso);
  return exists && iso >= '1900-01-01' ? iso : undefined;
}

const labelOf = (key: PropertyKey | undefined) =>
  STAFF_IMPORT_COLUMNS.find((column) => column.key === key)?.label ?? 'Ligne';
const byName = (choices: Named[], name: string) =>
  choices.find((choice) => sameKey(choice.name) === sameKey(name));

/** Contrôle une ligne seule et la traduit en dossier, ou dit ce qui ne va pas. */
function readRow(row: StaffImportRow, context: StaffImportContext): StaffInput | string {
  const missing = STAFF_IMPORT_COLUMNS.find(
    (column) => 'required' in column && !row[column.key].trim(),
  );
  if (missing) return `${missing.label} : à remplir`;
  const category = STAFF_CATEGORIES.find((name) => sameKey(name) === sameKey(row.category));
  if (!category) return `Catégorie inconnue : ${row.category}`;

  const campus = row.campus.trim() ? byName(context.campuses, row.campus) : null;
  if (campus === undefined) return `Campus inconnu : ${row.campus}`;
  if (campus && context.campusId && campus.id !== context.campusId)
    return 'Campus hors de votre accès';
  const department = row.department.trim() ? byName(context.departments, row.department) : null;
  if (department === undefined) return `Département inconnu : ${row.department}`;

  const hiredOn = importDate(row.hiredOn);
  if (hiredOn === undefined) return 'Date de recrutement : écrivez JJ/MM/AAAA';
  const birthDate = importDate(row.birthDate);
  if (birthDate === undefined) return 'Date de naissance : écrivez JJ/MM/AAAA';
  if (birthDate && birthDate >= context.today) return 'Date de naissance : elle est à venir';

  for (const key of ['phone', 'emergencyPhone'] as const)
    if (row[key].trim() && !phoneInputSchema.safeParse(row[key]).success)
      return `${labelOf(key)} : numéro invalide`;
  const phone = (raw: string) => (raw.trim() ? normalizePhone(raw, context.country) : '');

  const parsed = staffInputSchema.safeParse({
    ...row,
    category,
    campusId: campus?.id ?? context.campusId,
    departmentId: department?.id ?? null,
    hiredOn,
    birthDate,
    phone: phone(row.phone),
    emergencyPhone: phone(row.emergencyPhone),
  });
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0]!;
  const reason = issue.code === 'too_big' ? 'texte trop long' : 'valeur invalide';
  return `${labelOf(issue.path[0])} : ${reason}`;
}

const nameKey = (person: Pick<Person, 'firstName' | 'lastName'>) =>
  sameKey(`${person.lastName}|${person.firstName}`);
const differ = (a: string, b: string) => !!a && !!b && a !== b;
/** À nom égal, la date de naissance tranche ; si l'une manque, c'est le téléphone ; sans rien de différent, c'est la même personne. */
const isSamePerson = (a: Omit<Person, 'number'>, b: Omit<Person, 'number'>) =>
  a.birthDate && b.birthDate ? a.birthDate === b.birthDate : !differ(a.phone, b.phone);

/**
 * Contrôle toutes les lignes : contenu, matricules et personnes en double (dans le fichier et dans l'école).
 * Un enseignant est relié au compte de l'école qui porte son numéro de téléphone.
 */
export function checkStaffImport(
  rows: StaffImportRow[],
  context: StaffImportContext,
): { valid: StaffInput[]; errors: StaffImportError[] } {
  const valid: StaffInput[] = [];
  const errors: StaffImportError[] = [];
  const numbers = new Map(context.people.map((person) => [sameKey(person.number), 'l’école']));
  const people = new Map<string, { person: Omit<Person, 'number'>; message: string }[]>();
  const remember = (person: Omit<Person, 'number'>, message: string) => {
    const known = people.get(nameKey(person));
    if (known) known.push({ person, message });
    else people.set(nameKey(person), [{ person, message }]);
  };
  for (const person of context.people)
    remember(person, 'Déjà dans le personnel de l’école. Homonyme ? Créez son dossier à la main');
  const teachers = new Map(context.freeTeachers.map(({ id, phone }) => [phone, id]));

  for (const row of rows) {
    const reject = (message: string) => errors.push({ line: row.line, message });
    const input = readRow(row, context);
    if (typeof input === 'string') {
      reject(input);
      continue;
    }
    const taken = input.number && numbers.get(sameKey(input.number));
    if (taken) {
      reject(`Matricule déjà utilisé dans ${taken}`);
      continue;
    }
    const twin = people.get(nameKey(input))?.find(({ person }) => isSamePerson(person, input));
    if (twin) {
      reject(twin.message);
      continue;
    }
    if (input.number) numbers.set(sameKey(input.number), `le fichier (ligne ${row.line})`);
    remember(
      input,
      `Déjà à la ligne ${row.line} du fichier. Homonyme ? Précisez les deux dates de naissance`,
    );
    const teacherId = input.category === 'Enseignant' ? teachers.get(input.phone) : undefined;
    if (teacherId) teachers.delete(input.phone);
    valid.push({ ...input, teacherId: teacherId ?? null });
  }
  return { valid, errors };
}
