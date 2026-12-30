import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { CONTRACT_TYPES, PAY_MODES, type ContractType, type PayMode } from '@sge/shared';
import { Button, Field, Input, Section, Select, Textarea } from '~/components/ui';

/** Nouveau contrat : les champs suivent le type (un CDI n'a pas de fin) et le mode de rémunération. */
export function ContractForm() {
  const [type, setType] = useState<ContractType>('CDI');
  const [payMode, setPayMode] = useState<PayMode>('Mensuel');
  const busy = useNavigation().state !== 'idle';
  return (
    <Section title="Nouveau contrat">
      <Form method="post" className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="intent" value="contract" />
        <Field label="Type">
          <Select
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value as ContractType)}
          >
            {CONTRACT_TYPES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </Select>
        </Field>
        <Field label="Référence" hint="Vide : numéro automatique.">
          <Input name="reference" maxLength={60} />
        </Field>
        <Field label="Début">
          <Input type="date" name="startDate" required />
        </Field>
        {type !== 'CDI' && (
          <Field label={type === 'CDD' ? 'Fin' : 'Fin (facultatif)'}>
            <Input type="date" name="endDate" required={type === 'CDD'} />
          </Field>
        )}
        <Field label="Signé le" hint="Vide : en attente de signature.">
          <Input type="date" name="signedOn" />
        </Field>
        <Field label="Rémunération">
          <Select
            name="payMode"
            value={payMode}
            onChange={(e) => setPayMode(e.target.value as PayMode)}
          >
            {PAY_MODES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </Select>
        </Field>
        {payMode !== 'Horaire' && (
          <Field label="Salaire mensuel (FCFA)">
            <Input name="baseSalary" inputMode="decimal" placeholder="Ex. 185 000" required />
          </Field>
        )}
        {payMode !== 'Mensuel' && (
          <Field label="Taux horaire (FCFA)">
            <Input name="hourlyRate" inputMode="decimal" placeholder="Ex. 3 500" required />
          </Field>
        )}
        <Field label="Conditions particulières" className="sm:col-span-2">
          <Textarea name="conditions" maxLength={2000} />
        </Field>
        <Button type="submit" icon="plus" disabled={busy} className="sm:col-span-2">
          Ajouter le contrat
        </Button>
      </Form>
    </Section>
  );
}
