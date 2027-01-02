import { Form, useNavigation } from 'react-router';
import { addDays, PAYMENT_METHODS, todayIso } from '@sge/shared';
import { Button, Field, Input, Section, Select } from '~/components/ui';

/** Saisie d'un paiement reçu ; la période proposée suit la dernière échéance payée. */
export function PaymentForm({
  subscription: { period, trial, endsOn },
}: {
  subscription: { period: 'mensuelle' | 'annuelle'; trial: boolean; endsOn: string | null };
}) {
  const navigation = useNavigation();
  const today = todayIso();
  const from = !trial && endsOn && endsOn >= today ? addDays(endsOn, 1) : today;
  const to = addDays(from, period === 'annuelle' ? 364 : 29);
  return (
    <Section title="Enregistrer un paiement">
      <Form method="post" className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="intent" value="pay" />
        <Field label="Montant (FCFA)">
          <Input name="amount" inputMode="numeric" className="tnum" required />
        </Field>
        <Field label="Reçu le">
          <Input
            name="paidOn"
            type="date"
            defaultValue={today}
            max={today}
            className="tnum"
            required
          />
        </Field>
        <Field label="Moyen de paiement">
          <Select name="method">
            {PAYMENT_METHODS.map((method) => (
              <option key={method}>{method}</option>
            ))}
          </Select>
        </Field>
        <Field label="Référence (facultatif)">
          <Input name="reference" placeholder="Ex. numéro de transaction" />
        </Field>
        <Field label="Période couverte, du">
          <Input name="coversFrom" type="date" defaultValue={from} className="tnum" required />
        </Field>
        <Field label="au">
          <Input name="coversTo" type="date" defaultValue={to} className="tnum" required />
        </Field>
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" icon="check" disabled={navigation.state !== 'idle'}>
            Enregistrer
          </Button>
        </div>
      </Form>
    </Section>
  );
}
