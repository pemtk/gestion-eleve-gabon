import { Link } from 'react-router';
import { durationLabel, plural, type TeachingHoursRow } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Tag } from '~/components/ui';

const hours = (minutes: number) => (minutes ? durationLabel(minutes) : '—');

/** Heures de chaque enseignant sur le mois : prévues, données et validées. */
export function HoursTable({ rows, month }: { rows: TeachingHoursRow[]; month: string }) {
  return (
    <DataGrid
      columns="minmax(0,1.7fr) repeat(3, minmax(0,1fr)) minmax(0,1.3fr)"
      head={['Enseignant', 'Prévues', 'Données', 'Validées', 'État']}
      empty="Aucun cours prévu ce mois-ci. Les cours viennent des emplois du temps."
      rows={rows.map((row) => [
        <Link
          key="name"
          to={`/ecole/heures?mois=${month}&prof=${encodeURIComponent(row.teacherId)}`}
        >
          {row.name}
        </Link>,
        hours(row.planned),
        hours(row.done),
        hours(row.validated),
        <Tag
          key="state"
          tone={row.toRecord ? 'warn' : row.done && row.done === row.validated ? 'hi' : 'n'}
        >
          {row.toRecord
            ? plural(row.toRecord, 'cours à suivre', 'cours à suivre')
            : !row.done
              ? 'Rien à valider'
              : row.done === row.validated
                ? 'Validé'
                : 'À valider'}
        </Tag>,
      ])}
    />
  );
}
