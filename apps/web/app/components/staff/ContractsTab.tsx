import type { StaffContract } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { ContractCard } from './ContractCard';
import { ContractForm } from './ContractForm';

/** Contrats d'une personne, du plus récent au plus ancien, et ajout d'un nouveau. */
export function ContractsTab({
  contracts,
  editable,
  today,
}: {
  contracts: StaffContract[];
  editable: boolean;
  today: string;
}) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        {contracts.map((contract) => (
          <ContractCard key={contract.id} contract={contract} editable={editable} today={today} />
        ))}
        {!contracts.length && <EmptyState icon="file-text" title="Aucun contrat enregistré" />}
      </div>
      {editable && <ContractForm key={contracts.length} />}
    </div>
  );
}
