import { describe, expect, it } from 'vitest';
import { csvCell, decodeCsv, readCsv } from './csv-table.js';
import { checkStaffImport, importDate, type StaffImportContext } from './staff-import-check.js';
import { buildStaffCsv, parseStaffCsv } from './staff-import.js';

const HEAD = 'Nom;Prénom;Catégorie;Fonction;Matricule;Campus;Téléphone;Date de naissance';
const context: StaffImportContext = {
  country: 'CF',
  today: '2026-12-31',
  campusId: null,
  campuses: [
    { id: 'c1', name: 'Campus principal' },
    { id: 'c2', name: 'Annexe' },
  ],
  departments: [],
  people: [
    { number: 'P-0001', firstName: 'Marie', lastName: 'Yakité', birthDate: null, phone: '' },
  ],
  freeTeachers: [{ id: 't9', phone: '+23670123456' }],
};
const check = (lines: string[], patch: Partial<StaffImportContext> = {}) =>
  checkStaffImport(parseStaffCsv([HEAD, ...lines].join('\n')).rows, { ...context, ...patch });
const messages = (lines: string[], patch?: Partial<StaffImportContext>) =>
  check(lines, patch).errors.map((error) => `${error.line} ${error.message}`);

describe('fichier CSV', () => {
  it('lit les guillemets, les retours à la ligne et garde les vrais numéros de ligne', () => {
    expect(readCsv('\ufeffa;b\r\n"x;""y""\nz";\'=1\r\n\r\n;\r\nc;d')).toEqual([
      { line: 1, cells: ['a', 'b'] },
      { line: 2, cells: ['x;"y"\nz', '=1'] },
      { line: 6, cells: ['c', 'd'] },
    ]);
  });
  it('protège les séparateurs et les formules de tableur', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell('Ndong; "Serge"')).toBe('"Ndong; ""Serge"""');
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+23670123456')).toBe('+23670123456');
  });
  it('lit les accents d’un fichier enregistré par Excel sous Windows', () => {
    expect(decodeCsv(new Uint8Array([80, 114, 0xe9, 110, 111, 109]))).toBe('Prénom');
    expect(decodeCsv(new TextEncoder().encode('Prénom'))).toBe('Prénom');
  });
});

describe('import du personnel', () => {
  it('reconnaît les colonnes sans accents ni ordre, et nomme celles qui manquent ou sont ignorées', () => {
    const file = parseStaffCsv('PRENOM,nom,Statut\nJudith,Ngaïssona,Actif');
    expect(file.missingColumns).toEqual(['Catégorie', 'Fonction']);
    expect(file.ignoredColumns).toEqual(['Statut']);
    expect(file.rows[0]).toMatchObject({ line: 2, lastName: 'Ngaïssona', firstName: 'Judith' });
  });
  it('réécrit un fichier identique à celui qu’il a lu', () => {
    const { rows } = parseStaffCsv(`${HEAD}\n"Ngaï;ssona";Judith;Direction;-Adjointe;;;;`);
    expect(parseStaffCsv(buildStaffCsv(rows)).rows).toEqual(rows);
  });
  it('traduit une ligne en dossier et relie le compte enseignant du même numéro', () => {
    const { valid, errors } = check([
      'Ngaïssona;Judith;ENSEIGNANT;Professeure;;annexe;70 12 34 56;5/9/1988',
    ]);
    expect(errors).toEqual([]);
    expect(valid[0]).toMatchObject({
      category: 'Enseignant',
      campusId: 'c2',
      phone: '+23670123456',
      birthDate: '1988-09-05',
      status: 'Actif',
      teacherId: 't9',
    });
    expect(check(['A;B;Direction;C;;;70 12 34 56;']).valid[0]!.teacherId).toBeNull();
  });
  it('dit ce qui ne va pas, ligne par ligne', () => {
    expect(
      messages([
        ';Judith;Direction;Adjointe;;;;',
        'A;B;Cuisinier;C;;;;',
        'A;B;Direction;C;;Nord;;',
        'A;B;Direction;C;;;2,3670E+10;',
        'A;B;Direction;C;;;;31/02/1990',
        'A;B;Direction;C;;;;01/01/2030',
        `A;B;Direction;${'x'.repeat(130)};;;;`,
      ]),
    ).toEqual([
      '2 Nom : à remplir',
      '3 Catégorie inconnue : Cuisinier',
      '4 Campus inconnu : Nord',
      '5 Téléphone : numéro invalide',
      '6 Date de naissance : écrivez JJ/MM/AAAA',
      '7 Date de naissance : elle est à venir',
      '8 Fonction : texte trop long',
    ]);
  });
  it('refuse les doublons de matricule et de personne, mais accepte un vrai homonyme', () => {
    expect(
      messages([
        'YAKITE;marie;Direction;Adjointe;;;70 00 00 01;01/01/1980',
        'A;B;Direction;C;p-0001;;;',
        'Koyt;Paul;Surveillant;Portier;S1;;;01/01/1980',
        'Koyt;Paul;Surveillant;Portier;S2;;;01/01/1980',
        'Koyt;Paul;Surveillant;Portier;S3;;;02/02/1990',
        'Zed;Ali;Surveillant;Portier;S1;;;',
      ]),
    ).toEqual([
      '2 Déjà dans le personnel de l’école. Homonyme ? Créez son dossier à la main',
      '3 Matricule déjà utilisé dans l’école',
      '5 Déjà à la ligne 4 du fichier. Homonyme ? Précisez les deux dates de naissance',
      '7 Matricule déjà utilisé dans le fichier (ligne 4)',
    ]);
  });
  it('place les personnes sur le campus d’un accès limité, et refuse les autres campus', () => {
    const limited = { campusId: 'c2' };
    expect(check(['A;B;Direction;C;;;;'], limited).valid[0]!.campusId).toBe('c2');
    expect(messages(['A;B;Direction;C;;Campus principal;;'], limited)).toEqual([
      '2 Campus hors de votre accès',
    ]);
  });
  it('lit les dates françaises et internationales', () => {
    expect(['', '1/2/2024', '2024-02-01', '01.02.2024'].map(importDate)).toEqual([
      null,
      '2024-02-01',
      '2024-02-01',
      '2024-02-01',
    ]);
    expect(['01/02/24', 'hier', '2024-13-01'].map(importDate)).toEqual(Array(3).fill(undefined));
  });
});
