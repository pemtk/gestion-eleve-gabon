import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { formatMoney, type PayAdjustment } from '@sge/shared';
import { Button, Field, Input, Section, Select } from '~/components/ui';

/** Éléments propres à ce bulletin (rappel, heures supplémentaires, retenue exceptionnelle), tant que la paie est un brouillon. */
export function AdjustmentsPanel({ adjustments }: { adjustments: PayAdjustment[] }) {
  const busy = useNavigation().state !== 'idle';
  const [gain, setGain] = useState(true);
  return (
    <Section title="Éléments de ce mois">
      {adjustments.length > 0 && (
        <ul className="mb-4">
          {adjustments.map((line) => (
            <li
              key={line.id}
              className="tnum flex items-center gap-3 border-b border-divider py-2 text-[14px]"
            >
              <span className="min-w-0 flex-1">
                {line.label}
                <span className="block text-[12.5px] text-neutral-600">
                  {line.gain ? '+' : '-'} {formatMoney(line.amount)}
                </span>
              </span>
              <Form method="post">
                <input type="hidden" name="intent" value="removeAdjustment" />
                <input type="hidden" name="id" value={line.id} />
                <Button
                  type="submit"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`Retirer ${line.label}`}
                >
                  Retirer
                </Button>
              </Form>
            </li>
          ))}
        </ul>
      )}
      <Form method="post" className="flex flex-col gap-3" key={adjustments.length}>
        <input type="hidden" name="intent" value="adjustment" />
        <Field label="Intitulé">
          <Input name="label" required maxLength={80} placeholder="Ex. Heures supplémentaires" />
        </Field>
        <Field label="Nature">
          <Select
            name="gain"
            value={gain ? 'true' : 'false'}
            onChange={(e) => setGain(e.target.value === 'true')}
          >
            <option value="true">À ajouter au salaire</option>
            <option value="false">À retenir sur le salaire</option>
          </Select>
        </Field>
        <Field label="Montant (FCFA)">
          <Input name="amount" inputMode="decimal" required />
        </Field>
        {gain && (
          <label className="flex items-center gap-2.5 text-[14px]">
            <input
              type="checkbox"
              name="taxable"
              defaultChecked
              className="h-4 w-4 accent-accent"
            />
            Soumis aux cotisations et à l’impôt
          </label>
        )}
        <Button type="submit" variant="secondary" disabled={busy}>
          Ajouter et recalculer
        </Button>
      </Form>
    </Section>
  );
}
