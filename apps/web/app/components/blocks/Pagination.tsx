import { Link, useSearchParams } from 'react-router';

/** Passage d'une page à l'autre d'une longue liste ; la page est dans l'adresse (`?page=2`). Rien si tout tient sur une page. */
export function Pagination({ page, pages }: { page: number; pages: number }) {
  const [params] = useSearchParams();
  if (pages < 2) return null;
  const to = (target: number) => {
    const next = new URLSearchParams(params);
    next.set('page', String(target));
    return `?${next}`;
  };
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-4 text-[13.5px]">
      {page > 1 && <Link to={to(page - 1)}>Précédente</Link>}
      <span className="tnum text-neutral-700">
        Page {page} sur {pages}
      </span>
      {page < pages && <Link to={to(page + 1)}>Suivante</Link>}
    </nav>
  );
}
