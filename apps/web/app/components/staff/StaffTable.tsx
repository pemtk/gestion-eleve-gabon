import { Link } from 'react-router';
import type { StaffListResult } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { LinkButton, Tag, toneOf } from '~/components/ui';
import { StaffPhoto } from './StaffPhoto';

/** Liste paginée du personnel ; chaque nom ouvre le dossier. */
export function StaffTable({
  list,
  pageLink,
}: {
  list: StaffListResult;
  pageLink: (page: number) => string;
}) {
  return (
    <>
      <DataGrid
        columns="100px minmax(0,1.6fr) minmax(0,1.6fr) minmax(0,1.2fr) minmax(0,1fr)"
        head={['Matricule', 'Nom', 'Fonction', 'Campus', 'Statut']}
        empty="Aucun dossier ne correspond."
        rows={list.rows.map((row) => [
          row.number,
          <span key="name" className="flex items-center gap-2.5">
            <StaffPhoto person={row} />
            <Link to={`/ecole/personnel/${row.id}`}>
              {row.lastName} {row.firstName}
            </Link>
          </span>,
          <span key="job">
            {row.jobTitle}
            {row.department && (
              <span className="block text-[12px] text-neutral-600">{row.department}</span>
            )}
          </span>,
          row.campus ?? '—',
          <Tag key="status" tone={toneOf(row.status)}>
            {row.status}
          </Tag>,
        ])}
      />
      {list.pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-center gap-3 text-[13.5px]">
          {list.page > 1 && (
            <LinkButton variant="secondary" to={pageLink(list.page - 1)}>
              Précédente
            </LinkButton>
          )}
          <span className="tnum">
            Page {list.page} sur {list.pages}
          </span>
          {list.page < list.pages && (
            <LinkButton variant="secondary" to={pageLink(list.page + 1)}>
              Suivante
            </LinkButton>
          )}
        </nav>
      )}
    </>
  );
}
