import { useState } from 'react';
import { Form } from 'react-router';
import {
  PAY_ITEM_KINDS,
  PAY_ITEM_METHODS,
  type PayBracket,
  type PayItem,
  type PayItemKind,
  type PayItemMethod,
} from '@sge/shared';
import { Button, Field, Input, Select } from '~/components/ui';
import { BracketsEditor } from './BracketsEditor';
import { PayItemPeople, type Person } from './PayItemPeople';

const french = (value: string | null | undefined) => value?.replace('.', ',') ?? '';
const BASES: Record<PayItemKind, string> = {
  'Prime ou indemnité': 'Pourcentage du salaire de base',
  Cotisation: 'Pourcentage du salaire soumis',
  Impôt: 'Pourcentage du salaire soumis, cotisations déduites',
  Retenue: 'Pourcentage du salaire brut',
};

/** Création ou modification d'une rubrique de paie. */
export function PayItemForm({
  item,
  people,
  onSubmitted,
}: {
  item?: PayItem;
  people: { id: string; name: string }[];
  onSubmitted: () => void;
}) {
  const [kind, setKind] = useState<PayItemKind>(item?.kind ?? 'Prime ou indemnité');
  const [method, setMethod] = useState<PayItemMethod>(item?.method ?? 'Montant');
  const [brackets, setBrackets] = useState<PayBracket[]>(
    item?.brackets.length ? item.brackets : [{ upTo: null, rate: '' }],
  );
  const [chosen, setChosen] = useState<Person[] | null>(
    item && !item.everyone ? item.people : null,
  );
  const methods = PAY_ITEM_METHODS.filter((name) => name !== 'Barème' || kind === 'Impôt');
  return (
    <Form
      method="post"
      className="flex flex-col gap-3.5"
      onSubmit={() => setTimeout(onSubmitted, 0)}
    >
      <input type="hidden" name="intent" value="item" />
      <input type="hidden" name="id" value={item?.id ?? ''} />
      <input type="hidden" name="brackets" value={JSON.stringify(brackets)} />
      <input type="hidden" name="people" value={JSON.stringify(chosen)} />
      <Field label="Nom">
        <Input name="name" required maxLength={80} defaultValue={item?.name} />
      </Field>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Nature">
          <Select
            name="kind"
            value={kind}
            onChange={(e) => {
              const next = e.target.value as PayItemKind;
              setKind(next);
              if (next !== 'Impôt' && method === 'Barème') setMethod('Taux');
            }}
          >
            {PAY_ITEM_KINDS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Calcul">
          <Select
            name="method"
            value={method}
            onChange={(e) => setMethod(e.target.value as PayItemMethod)}
          >
            {methods.map((name) => (
              <option key={name} value={name}>
                {name === 'Barème'
                  ? 'Barème par tranches'
                  : name === 'Taux'
                    ? 'Taux'
                    : 'Montant fixe'}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {method === 'Montant' && (
        <Field label="Montant par mois (FCFA)">
          <Input name="amount" inputMode="decimal" required defaultValue={french(item?.amount)} />
        </Field>
      )}
      {method === 'Taux' && (
        <Field label="Taux (%)" hint={BASES[kind]}>
          <Input name="rate" inputMode="decimal" required defaultValue={french(item?.rate)} />
        </Field>
      )}
      {method === 'Barème' && <BracketsEditor brackets={brackets} onChange={setBrackets} />}
      {kind === 'Cotisation' && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Salaire plafond (facultatif)">
            <Input name="ceiling" inputMode="decimal" defaultValue={french(item?.ceiling)} />
          </Field>
          <Field label="Part employeur, en % (facultatif)">
            <Input
              name="employerRate"
              inputMode="decimal"
              defaultValue={french(item?.employerRate)}
            />
          </Field>
        </div>
      )}
      {kind === 'Prime ou indemnité' && (
        <label className="flex items-center gap-2.5 text-[14px]">
          <input
            type="checkbox"
            name="taxable"
            defaultChecked={item?.taxable ?? true}
            className="h-4 w-4 accent-accent"
          />
          Soumise aux cotisations et à l’impôt
        </label>
      )}
      <PayItemPeople
        people={people}
        chosen={chosen}
        onChange={setChosen}
        withAmount={method === 'Montant'}
      />
      <Button type="submit" icon="check">
        Enregistrer la rubrique
      </Button>
    </Form>
  );
}
