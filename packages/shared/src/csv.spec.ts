import { describe, expect, it } from 'vitest';
import { buildStudentCsv, parseStudentCsv, studentOfRow, validateStudentRow } from './csv.js';

const classes = ['3ème B', '4ème A'];

describe('parseStudentCsv', () => {
  it('accepte les lignes valides et signale les erreurs ligne par ligne', () => {
    const csv = [
      'nom,prénom,téléphone,classe',
      'Mboumba,Ruth,+241 07 55 12 90,3ème B',
      'Obame,Léa,07 7,4ème A',
      'Mouketou,,07 31 66 02 11,3ème B',
      'Eyeghe,Paul,07 90 21 45 10,6ème Z',
    ].join('\n');
    const { rows, missingColumns } = parseStudentCsv(csv, classes);
    expect(missingColumns).toEqual([]);
    expect(rows.map((r) => r.error)).toEqual([
      undefined,
      'Numéro invalide',
      'Prénom manquant',
      'Classe inconnue',
    ]);
    expect(rows[1]?.line).toBe(3);
  });

  it('gère le point-virgule et signale les colonnes manquantes', () => {
    expect(
      parseStudentCsv('nom;prénom;téléphone;classe\nA;B;07123456;3ème B', classes).rows[0]?.error,
    ).toBeUndefined();
    expect(parseStudentCsv('nom;prénom\nA;B', classes).missingColumns).toEqual(['classe']);
  });
});

describe('validateStudentRow / buildStudentCsv', () => {
  it('revalide une ligne corrigée', () => {
    const row = {
      line: 14,
      nom: 'Obame',
      prenom: 'Léa',
      phone: '+241 07 55 12 90',
      classe: '3ème B',
    };
    expect(validateStudentRow({ ...row, phone: '07 7' }, classes)).toBe('Numéro invalide');
    expect(validateStudentRow(row, classes)).toBeUndefined();
  });
  it('reconstruit un CSV relisible', () => {
    const csv = buildStudentCsv([
      { nom: 'Mba', prenom: 'Léa', phone: '07 12 34 56', classe: '3ème B' },
    ]);
    expect(parseStudentCsv(csv, classes).rows[0]?.error).toBeUndefined();
  });
});

describe('fiche complète', () => {
  const header =
    'nom;prénom;classe;téléphone;sexe;date de naissance;parent;lien;téléphone du parent';
  const parse = (...lines: string[]) =>
    parseStudentCsv([header, ...lines].join('\n'), classes).rows;

  it('accepte un élève sans téléphone, et deux enfants avec le même parent', () => {
    const rows = parse(
      'Ngaro;Petit;3ème B;;M;05/03/2015;Ruth Ngaro;Mère;75 00 00 01',
      'Ngaro;Grand;4ème A;;garçon;;Ruth Ngaro;mere;75 00 00 01',
    );
    expect(rows.map((row) => row.error)).toEqual([undefined, undefined]);
    expect(studentOfRow(rows[0]!, 'c1')).toMatchObject({
      phone: '',
      sex: 'M',
      birthDate: '2015-03-05',
      contacts: [{ name: 'Ruth Ngaro', relation: 'Mère', phone: '75 00 00 01' }],
    });
  });

  it('explique ce qui ne va pas', () => {
    const rows = parse(
      'A;Un;3ème B;;X;;;;',
      'B;Deux;3ème B;;;31/02/2015;;;',
      'C;Trois;3ème B;;;;Ruth;Mère;',
      'D;Quatre;3ème B;;;;Ruth;cousine;75 00 00 01',
    );
    expect(rows.map((row) => row.error)).toEqual([
      'Sexe : écrivez F ou M',
      'Date de naissance : écrivez JJ/MM/AAAA',
      'Téléphone du parent manquant',
      'Lien inconnu',
    ]);
  });

  it('les lignes corrigées gardent toutes leurs colonnes', () => {
    const [row] = parse('Ngaro;Petit;3ème B;;F;05/03/2015;Ruth; « Mère » ;75 00 00 01');
    const fixed = { ...row!, lien: 'Mère' };
    const [again] = parseStudentCsv(buildStudentCsv([fixed]), classes).rows;
    expect(again?.error).toBeUndefined();
    expect(again).toMatchObject({
      sexe: 'F',
      naissance: '05/03/2015',
      contact: 'Ruth',
    });
  });
});

describe('numéros en double', () => {
  it('refuse un numéro déjà présent plus haut dans le fichier (un numéro = un compte)', () => {
    const csv = [
      'nom,prénom,téléphone,classe',
      'A,Un,+241 07 11 22 33,3ème B',
      'B,Deux,07 11 22 33,3ème B',
      'C,Trois,07 99 88 77,4ème A',
    ].join('\n');
    const { rows } = parseStudentCsv(csv, classes);
    expect(rows.map((r) => r.error)).toEqual([
      undefined,
      'Numéro en double dans le fichier',
      undefined,
    ]);
  });
});
