import { and, eq } from 'drizzle-orm';
import {
  sumMoney,
  type ReportColumn,
  type ReportFilter,
  type ReportValue,
} from '@sge/shared';
import { staff } from '../../db/schema.js';
import { inScope, type StaffScope } from '../staff-access.service.js';

export interface ReportContext {
  scope: StaffScope;
  filter: ReportFilter;
  /** Premier et dernier jour de la période. */
  from: string;
  to: string;
}
/** Contenu calculé d'un rapport, avant sa mise en page. */
export interface ReportTable {
  columns: ReportColumn[];
  rows: ReportValue[][];
  totals: ReportValue[] | null;
}

/** Personnel visible de cet accès et retenu par les filtres (campus, département et catégorie actuels de la personne). */
export const inReport = ({ scope, filter }: ReportContext) =>
  and(
    inScope(scope),
    filter.campusId ? eq(staff.campusId, filter.campusId) : undefined,
    filter.departmentId
      ? eq(staff.departmentId, filter.departmentId)
      : undefined,
    filter.category ? eq(staff.category, filter.category) : undefined,
  );

export const fullName = (person: { firstName: string; lastName: string }) =>
  `${person.lastName} ${person.firstName}`;

/** Décrit les colonnes en une ligne chacune : libellé et type. */
export const columnsOf = (
  ...columns: [string, ReportColumn['type']][]
): ReportColumn[] => columns.map(([label, type]) => ({ label, type }));

/** Ligne de total : somme des colonnes demandées (montants exacts), vide ailleurs. Null sans aucune ligne. */
export function totalsOf(
  columns: ReportColumn[],
  rows: ReportValue[][],
  summed: number[],
): ReportValue[] | null {
  if (!rows.length) return null;
  return columns.map(({ type }, index) => {
    if (index === 0) return 'Total';
    if (!summed.includes(index)) return null;
    const values = rows.map((row) => row[index] ?? 0);
    return type === 'money'
      ? sumMoney(values.map(String))
      : values.reduce<number>((sum, value) => sum + Number(value), 0);
  });
}
