import { Form, useNavigation } from 'react-router';
import { LOAN_KINDS } from '@sge/shared';
import { Button, Field, Input, Section, Select } from '~/components/ui';
import { LoanTermsFields } from './LoanTermsFields';

/** Nouvelle demande d'avance ou de prêt. */
export function LoanRequestForm({
  people,
  month,
}: {
  people: { id: string; name: string }[];
  month: string;
}) {
  const busy = useNavigation().state !== 'idle';
  return (
    <Section title="Nouvelle demande">
      <Form method="post" className="flex flex-col gap-3">
        <Field label="Personne">
          <Select name="staffId" required defaultValue="">
            <option value="" disabled>
              Choisir
            </option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nature">
          <Select name="kind">
            {LOAN_KINDS.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </Select>
        </Field>
        <LoanTermsFields month={month} />
        <Field label="Motif">
          <Input name="reason" required maxLength={300} />
        </Field>
        <Button type="submit" icon="send" disabled={busy}>
          Enregistrer la demande
        </Button>
      </Form>
    </Section>
  );
}
