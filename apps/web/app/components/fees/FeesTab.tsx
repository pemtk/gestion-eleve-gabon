import { formatMoney, type Fee } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Icon } from '~/components/icon';
import { DialogForm, Notice } from '~/components/ui';
import { dateLabel } from '~/lib/date';
import { FeeFields } from './FeeFields';

/** Onglet « Tarifs » : les frais de l'année en cours et les classes qui les doivent. */
export function FeesTab({
  year,
  fees,
  classes,
  editable,
}: {
  year: string;
  fees: Fee[];
  classes: { id: string; name: string }[];
  editable: boolean;
}) {
  if (!year)
    return (
      <Notice tone="info">
        Activez d’abord une année scolaire dans la configuration pour fixer les tarifs.
      </Notice>
    );
  const names = (fee: Fee) =>
    classes
      .filter((c) => fee.classIds.includes(c.id))
      .map((c) => c.name)
      .join(', ') || 'Toute l’école';
  return (
    <>
      {editable && (
        <div>
          <DialogForm
            variant="primary"
            icon="plus"
            label="Ajouter un tarif"
            title="Nouveau tarif"
            submit="Enregistrer"
            fields={{ intent: 'saveFee' }}
          >
            <FeeFields classes={classes} />
          </DialogForm>
        </div>
      )}
      <DataGrid
        title={`Tarifs ${year}`}
        columns="minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.5fr) 6rem"
        head={['Frais', 'Montant', 'Date limite', 'Classes', '']}
        empty="Aucun tarif pour cette année. Ajoutez par exemple l’inscription, puis chaque tranche de scolarité."
        rows={fees.map((fee) => [
          fee.label,
          formatMoney(fee.amount),
          dateLabel(fee.dueOn),
          names(fee),
          editable && (
            <span key="actions" className="flex">
              <DialogForm
                variant="ghost"
                label={<Icon name="pencil" size={15} />}
                ariaLabel={`Modifier ${fee.label}`}
                title={fee.label}
                submit="Enregistrer"
                fields={{ intent: 'saveFee', id: fee.id }}
              >
                <FeeFields classes={classes} fee={fee} />
                <p className="text-[13px] text-neutral-700">
                  Le nouveau montant s’applique aussitôt à tous les élèves concernés.
                </p>
              </DialogForm>
              <DialogForm
                variant="ghost"
                label={<Icon name="trash-2" size={15} />}
                ariaLabel={`Supprimer ${fee.label}`}
                title={`Supprimer « ${fee.label} » ?`}
                submit="Supprimer"
                fields={{ intent: 'deleteFee', id: fee.id }}
              >
                <p className="text-[13.5px] text-neutral-700">
                  Les élèves ne devront plus ce frais et ses réductions sont perdues. L’argent déjà
                  encaissé reste sur leur compte.
                </p>
              </DialogForm>
            </span>
          ),
        ])}
      />
    </>
  );
}
