import { Form } from 'react-router';
import { Button, Field } from '~/components/ui';
import { useManualCodes } from '~/lib/manual-codes';
import { CodeInput } from './CodeInput';

/** Code reçu par SMS, ou remis par l'établissement sur un serveur sans SMS. */
export function OtpForm({ phone, busy }: { phone: string; busy: boolean }) {
  const manualCodes = useManualCodes();
  return (
    <Form method="post" className="flex flex-col gap-4">
      <input type="hidden" name="intent" value="verify" />
      <input type="hidden" name="phone" value={phone} />
      <Field
        label="Code à 6 chiffres"
        hint={
          manualCodes
            ? 'Pas de code ? Demandez-le à la direction.'
            : 'Pas de code ? Attendez une minute avant d’en redemander un.'
        }
      >
        <CodeInput />
      </Field>
      <Button type="submit" disabled={busy} className="!min-h-13 text-[19px]">
        Valider
      </Button>
    </Form>
  );
}
