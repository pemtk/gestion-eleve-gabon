/** Découpe une liste en pages ; une page demandée hors limites revient à la plus proche. */
export function paginate<T>(rows: T[], asked: string | null, size: number) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(Math.max(Number.parseInt(asked ?? '1', 10) || 1, 1), pages);
  return { rows: rows.slice((page - 1) * size, page * size), page, pages };
}

/** Texte comparable : sans accents ni majuscules. */
export const searchable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
