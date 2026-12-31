import { STAFF_CATEGORIES, reportFilterSchema, type ReportFilter } from '@sge/shared';

/** Filtres lus dans l'adresse ; une valeur absente ou mal formée revient à l'année en cours, sans filtre. */
export function reportFilter(params: URLSearchParams, today: string): ReportFilter {
  const fallback = { from: `${today.slice(0, 4)}-01`, to: today.slice(0, 7) };
  const category = STAFF_CATEGORIES.find((name) => name === params.get('category'));
  const rest = {
    campusId: params.get('campusId') || undefined,
    departmentId: params.get('departmentId') || undefined,
    category,
  };
  const wanted = reportFilterSchema.safeParse({
    from: params.get('from') ?? fallback.from,
    to: params.get('to') ?? fallback.to,
    ...rest,
  });
  return wanted.success ? wanted.data : { ...fallback, ...rest };
}

export const reportQuery = (filter: ReportFilter) =>
  new URLSearchParams(
    Object.entries(filter).filter((entry): entry is [string, string] => !!entry[1]),
  ).toString();
