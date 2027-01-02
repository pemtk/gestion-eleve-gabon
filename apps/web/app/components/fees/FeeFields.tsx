import { formatMoney, type Fee } from '@sge/shared';
import { Field, Input } from '~/components/ui';

/** Champs d'un tarif : nom, montant, date limite et classes concernées. */
export function FeeFields({
  classes,
  fee,
}: {
  classes: { id: string; name: string }[];
  fee?: Fee;
}) {
  return (
    <>
      <Field label="Nom du frais">
        <Input
          name="label"
          required
          maxLength={80}
          defaultValue={fee?.label}
          placeholder="Ex. Scolarité du 1er trimestre"
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Montant (FCFA)">
          <Input
            name="amount"
            inputMode="decimal"
            required
            defaultValue={fee && formatMoney(fee.amount, '').trim()}
            className="tnum"
          />
        </Field>
        <Field label="À payer au plus tard le">
          <Input name="dueOn" type="date" required defaultValue={fee?.dueOn} className="tnum" />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[12.5px] text-neutral-700">
          Classes concernées (aucune cochée : toute l’école)
        </legend>
        <div className="grid max-h-44 grid-cols-2 gap-x-3 overflow-y-auto rounded-md border border-divider px-3 py-1">
          {classes.map((c) => (
            <label key={c.id} className="flex min-h-9 items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                name="classIds"
                value={c.id}
                defaultChecked={fee?.classIds.includes(c.id)}
                className="h-4 w-4 flex-none accent-accent"
              />
              {c.name}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
