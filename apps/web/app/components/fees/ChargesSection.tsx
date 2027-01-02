import { formatMoney, toCents, type ChargeStatus, type FeeState } from '@sge/shared';
import { DialogForm, Field, Input, Section, Tag, type Tone } from '~/components/ui';
import { dateLabel } from '~/lib/date';

const TONES: Record<FeeState, Tone> = {
  Payé: 'hi',
  'En retard': 'warn',
  'Payé en partie': 'n',
  'À payer': 'n',
};

/** Ce que l'élève doit, frais par frais, du plus ancien au plus récent ; les versements règlent d'abord les plus anciens. */
export function ChargesSection({ lines, editable }: { lines: ChargeStatus[]; editable: boolean }) {
  return (
    <Section title="Frais">
      {!lines.length && (
        <p className="text-[14px] text-neutral-700">Aucun tarif ne concerne cet élève.</p>
      )}
      <ul>
        {lines.map((line) => {
          const reduced = toCents(line.discount) > 0n;
          return (
            <li
              key={line.feeId}
              className="tnum flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-divider py-3 text-[14px]"
            >
              <div className="min-w-0 flex-1">
                <span className="font-semibold">{line.label}</span>
                <span className="block text-[12.5px] text-neutral-600">
                  {line.year} · avant le {dateLabel(line.dueOn)}
                </span>
                {reduced && (
                  <span className="block text-[12.5px] text-neutral-700">
                    Réduction de {formatMoney(line.discount)} sur {formatMoney(line.amount)} :{' '}
                    {line.discountReason}
                  </span>
                )}
                {editable && (
                  <DialogForm
                    variant="ghost"
                    className="!px-0"
                    label={reduced ? 'Modifier la réduction' : 'Accorder une réduction'}
                    ariaLabel={`Réduction sur ${line.label}`}
                    title={`Réduction sur « ${line.label} »`}
                    submit="Enregistrer"
                    fields={{ intent: 'discount', feeId: line.feeId }}
                  >
                    <Field
                      label="Montant retiré (FCFA)"
                      hint={`Tarif : ${formatMoney(line.amount)}. Écrivez 0 pour retirer la réduction.`}
                    >
                      <Input
                        name="amount"
                        inputMode="decimal"
                        required
                        defaultValue={reduced ? formatMoney(line.discount, '').trim() : ''}
                      />
                    </Field>
                    <Field label="Motif">
                      <Input
                        name="reason"
                        maxLength={200}
                        defaultValue={line.discountReason}
                        placeholder="Ex. bourse, fratrie, arrivée en cours d’année"
                      />
                    </Field>
                  </DialogForm>
                )}
              </div>
              <div className="text-right">
                {formatMoney(line.net)}
                <span className="mt-1 block">
                  <Tag tone={TONES[line.state]}>{line.state}</Tag>
                </span>
                {toCents(line.left) > 0n && line.left !== line.net && (
                  <span className="mt-1 block text-[12.5px] text-neutral-700">
                    reste {formatMoney(line.left)}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
