import { plural, type StaffSummary } from '@sge/shared';
import { KpiGrid } from '~/components/blocks';

/** Chiffres du personnel visible par la personne connectée. */
export function StaffKpis({ summary }: { summary: StaffSummary }) {
  return (
    <KpiGrid
      kpis={[
        {
          icon: 'users',
          label: 'En poste',
          value: String(summary.active),
          unit: '',
          sub: 'dossiers non archivés',
        },
        {
          icon: 'graduation-cap',
          label: 'Enseignants',
          value: String(summary.teachers),
          unit: '',
          sub: `sur ${plural(summary.active, 'personne')}`,
        },
        {
          icon: 'user-x',
          label: 'Indisponibles',
          value: String(summary.unavailable),
          unit: '',
          sub: 'en congé ou suspendus',
        },
        {
          icon: 'file-text',
          label: 'Contrats à traiter',
          value: String(summary.contractsToHandle),
          unit: '',
          sub: 'à signer ou à renouveler',
        },
      ]}
    />
  );
}
