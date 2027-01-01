import type { PaymentSettings } from '@sge/shared';
import { Field, Input, Select } from '~/components/ui';

/** Date, mode, caisse ou compte et référence : mêmes champs pour un salaire, une avance ou un remboursement. */
export function PaymentFields({ settings, today }: { settings: PaymentSettings; today: string }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date">
          <Input type="date" name="paidOn" required defaultValue={today} max={today} />
        </Field>
        <Field label="Mode">
          <Select name="method" required>
            {settings.methods.map((method) => (
              <option key={method}>{method}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Caisse ou compte (facultatif)">
        <Input name="account" maxLength={60} list="payment-accounts" autoComplete="off" />
      </Field>
      <datalist id="payment-accounts">
        {settings.accounts.map((account) => (
          <option key={account} value={account} />
        ))}
      </datalist>
      <Field label="Référence de l’opération (facultatif)">
        <Input name="reference" maxLength={80} placeholder="Ex. numéro de reçu ou de transaction" />
      </Field>
    </>
  );
}
