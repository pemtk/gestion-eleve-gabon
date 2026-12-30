import type { StaffRecord } from './staff-access.service.js';

const HEAD =
  'Matricule;Nom;Prénom;Catégorie;Fonction;Département;Campus;Statut;Téléphone;E-mail;Recrutement;Départ';

/** Liste du personnel au format CSV (séparateur « ; », lu directement par Excel en français), sans rémunération. */
export function staffCsv(
  rows: {
    member: StaffRecord;
    campus: string | null;
    department: string | null;
  }[],
): string {
  return [
    HEAD,
    ...rows.map(({ member, campus, department }) =>
      [
        member.number,
        member.lastName,
        member.firstName,
        member.category,
        member.jobTitle,
        department,
        campus,
        member.status,
        member.phone,
        member.email,
        member.hiredOn,
        member.leftOn,
      ]
        .map(csvCell)
        .join(';'),
    ),
  ].join('\r\n');
}

/** Cellule CSV : guillemets si besoin, et jamais interprétée comme une formule par un tableur. */
export function csvCell(value: string | null): string {
  const raw = value ?? '';
  const isPhone = /^\+\d+$/.test(raw);
  const safe = /^[=+\-@\t\r]/.test(raw) && !isPhone ? `'${raw}` : raw;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
