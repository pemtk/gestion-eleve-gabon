import { Link } from 'react-router';
import { durationLabel, type StaffAttendanceSummary } from '@sge/shared';
import { DataGrid } from '~/components/blocks';

/** Bilan d'un mois : jours pointés de chaque personne. */
export function AttendanceMonth({ rows }: { rows: StaffAttendanceSummary[] }) {
  return (
    <DataGrid
      columns="minmax(0,1.8fr) repeat(6, minmax(0,1fr))"
      head={[
        'Personne',
        'Présences',
        'Absences',
        'Retards',
        'Départs',
        'Permissions',
        'Temps perdu',
      ]}
      empty="Aucun dossier du personnel en poste."
      rows={rows.map((row) => [
        <Link key="name" to={`/ecole/personnel/${row.staffId}`}>
          {row.name}
        </Link>,
        row.present,
        <span key="absent">
          {row.absent}
          {row.unjustified > 0 && (
            <span className="block text-[12px] text-accent-800">
              dont {row.unjustified} non justifiée{row.unjustified > 1 && 's'}
            </span>
          )}
        </span>,
        row.late,
        row.leftEarly,
        row.permission,
        row.lostMinutes ? durationLabel(row.lostMinutes) : '—',
      ])}
    />
  );
}
