import { Link } from 'react-router';
import type { ApplicationRow } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Tag, toneOf } from '~/components/ui';
import { dateLabel } from '~/lib/date';

/** Candidatures reçues, de la plus récente à la plus ancienne. */
export function ApplicationsTable({ applications }: { applications: ApplicationRow[] }) {
  return (
    <DataGrid
      columns="minmax(0,1.6fr) minmax(0,1fr) minmax(0,1.2fr) minmax(0,.6fr) minmax(0,1fr)"
      head={['Personne', 'Reçue le', 'Prochain entretien', 'Note', 'Étape']}
      empty="Aucune candidature ici."
      rows={applications.map((row) => [
        <span key="name">
          <Link to={`/ecole/recrutement/${row.id}`}>
            {row.lastName} {row.firstName}
          </Link>
          <span className="block text-[12px] text-neutral-600">
            {row.opening ?? 'Candidature spontanée'}
          </span>
        </span>,
        dateLabel(row.receivedOn),
        row.nextInterview
          ? `${dateLabel(row.nextInterview.date)} à ${row.nextInterview.time}`
          : '—',
        row.rating === null ? '—' : `${String(row.rating).replace('.', ',')} / 5`,
        <Tag key="state" tone={toneOf(row.status)}>
          {row.status}
        </Tag>,
      ])}
    />
  );
}
