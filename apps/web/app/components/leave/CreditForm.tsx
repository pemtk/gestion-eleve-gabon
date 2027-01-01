import { useEffect, useRef } from 'react';
import { Form, useActionData, useNavigation } from 'react-router';
import { LEAVE_CREDIT_KINDS } from '@sge/shared';
import { Button, Field, Input, Section, Select } from '~/components/ui';

/** Ajout de jours au solde de congé d'une personne, ou de tout le personnel en poste. */
export function CreditForm({ people }: { people?: { id: string; name: string }[] }) {
  const busy = useNavigation().state !== 'idle';
  const form = useRef<HTMLFormElement>(null);
  const result = useActionData() as { ok: boolean } | null | undefined;
  // Vidé après l'envoi : un second clic n'ajoute pas les mêmes jours deux fois.
  useEffect(() => {
    if (result?.ok) form.current?.reset();
  }, [result]);
  return (
    <Section title="Ajuster le solde">
      <Form ref={form} method="post" className="flex flex-col gap-3.5">
        <input type="hidden" name="intent" value="credit" />
        {people && (
          <Field label="Pour">
            <Select name="staffId" required defaultValue="">
              <option value="" disabled>
                Choisir
              </option>
              <option value="all">Tout le personnel en poste</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Nature">
          <Select name="kind">
            {LEAVE_CREDIT_KINDS.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </Select>
        </Field>
        <Field label="Jours" hint="Exemples : 2,5 ou -1 pour retirer un jour.">
          <Input name="days" inputMode="text" required pattern="-?[0-9]{1,3}([.,][0-9]{1,2})?" />
        </Field>
        <Field label="Précision (facultatif)">
          <Input name="note" maxLength={300} />
        </Field>
        <Button type="submit" icon="check" disabled={busy}>
          Ajouter au solde
        </Button>
      </Form>
    </Section>
  );
}
