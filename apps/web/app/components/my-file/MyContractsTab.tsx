import type { StaffContract } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { ContractCard } from '~/components/staff/ContractCard';

/** Ses contrats signés, du plus récent au plus ancien, en lecture seule. */
export function MyContractsTab({
  contracts,
  today,
}: {
  contracts: StaffContract[];
  today: string;
}) {
  if (!contracts.length) return <EmptyState icon="file-text" title="Aucun contrat signé" />;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {contracts.map((contract) => (
        <ContractCard key={contract.id} contract={contract} editable={false} today={today} />
      ))}
    </div>
  );
}
