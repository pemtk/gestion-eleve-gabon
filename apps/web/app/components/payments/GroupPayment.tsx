import { useState } from 'react';
import { Form } from 'react-router';
import {
  formatMoney,
  fromCents,
  plural,
  toCents,
  type PaymentSettings,
  type PayslipRow,
} from '@sge/shared';
import { Button, Dialog } from '~/components/ui';
import { PaymentFields } from './PaymentFields';

const leftOf = (row: PayslipRow) => toCents(row.net) - toCents(row.paid);

/** Paiement groupé : chaque personne cochée reçoit exactement ce qui lui reste dû. */
export function GroupPayment({
  rows,
  settings,
  today,
}: {
  rows: PayslipRow[];
  settings: PaymentSettings;
  today: string;
}) {
  const unpaid = rows.filter((row) => leftOf(row) > 0n);
  const [open, setOpen] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const chosen = unpaid.filter((row) => !skipped.includes(row.id));
  const total = fromCents(chosen.reduce((sum, row) => sum + leftOf(row), 0n));
  if (!unpaid.length) return null;
  return (
    <>
      <Button icon="wallet" onClick={() => setOpen(true)}>
        Payer les salaires
      </Button>
      <Dialog open={open} title="Payer les salaires" onClose={() => setOpen(false)}>
        {open && (
          <Form
            method="post"
            className="flex flex-col gap-3"
            onSubmit={() => setTimeout(() => setOpen(false), 0)}
          >
            <input type="hidden" name="intent" value="payGroup" />
            <ul className="max-h-60 overflow-y-auto rounded-md border border-divider px-3 py-1.5">
              {unpaid.map((row) => (
                <li key={row.id}>
                  <label className="tnum flex min-h-10 items-center gap-2.5 text-[14px]">
                    <input
                      type="checkbox"
                      name="slipIds"
                      value={row.id}
                      checked={!skipped.includes(row.id)}
                      onChange={() =>
                        setSkipped((ids) =>
                          ids.includes(row.id)
                            ? ids.filter((id) => id !== row.id)
                            : [...ids, row.id],
                        )
                      }
                      className="h-4 w-4 flex-none accent-accent"
                    />
                    <span className="min-w-0 flex-1">{row.name}</span>
                    {formatMoney(fromCents(leftOf(row)))}
                  </label>
                </li>
              ))}
            </ul>
            <p className="tnum text-[14px]" role="status">
              {plural(chosen.length, 'personne')} · <strong>{formatMoney(total)}</strong>
            </p>
            <PaymentFields settings={settings} today={today} />
            <Button type="submit" icon="check" disabled={!chosen.length}>
              Enregistrer ces paiements
            </Button>
          </Form>
        )}
      </Dialog>
    </>
  );
}
