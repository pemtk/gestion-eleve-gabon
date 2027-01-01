import { Form, useNavigation } from 'react-router';
import type { PaymentSettings } from '@sge/shared';
import { Button, Field, Section, Textarea } from '~/components/ui';

/** Modes de paiement et caisses ou comptes de l'école, un par ligne. */
export function PaymentSettingsForm({ settings }: { settings: PaymentSettings }) {
  const busy = useNavigation().state !== 'idle';
  return (
    <Section title="Modes de paiement">
      <Form method="post" className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="paymentSettings" />
        <Field label="Modes proposés" hint="Un par ligne.">
          <Textarea name="methods" rows={5} required defaultValue={settings.methods.join('\n')} />
        </Field>
        <Field label="Caisses et comptes (facultatif)" hint="Un par ligne.">
          <Textarea name="accounts" rows={3} defaultValue={settings.accounts.join('\n')} />
        </Field>
        <Button type="submit" variant="secondary" disabled={busy}>
          Enregistrer les modes
        </Button>
      </Form>
    </Section>
  );
}
