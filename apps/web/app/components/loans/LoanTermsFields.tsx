import { useState } from 'react';
import { formatMoney, loanTerms, monthLabel, type LoanSummary } from '@sge/shared';
import { Field, Input } from '~/components/ui';

const VALID = /^\d{1,12}([.,]\d{1,2})?$/;

/** Montant, durée et première retenue, avec la mensualité calculée sous les yeux. */
export function LoanTermsFields({
  loan,
  month,
  withRate = false,
}: {
  loan?: LoanSummary;
  month: string;
  withRate?: boolean;
}) {
  const [amount, setAmount] = useState(loan ? formatMoney(loan.amount, '').trim() : '');
  const [months, setMonths] = useState(String(loan?.months ?? 1));
  const [rate, setRate] = useState('0');
  const [start, setStart] = useState(loan && loan.startMonth > month ? loan.startMonth : month);
  const plain = amount.replace(/\s/g, '');
  const ready = VALID.test(plain) && VALID.test(rate) && Number(months) >= 1;
  const terms =
    ready && loanTerms(plain.replace(',', '.'), rate.replace(',', '.'), Math.floor(Number(months)));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Montant (FCFA)">
          <Input
            name="amount"
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Nombre de mensualités">
          <Input
            type="number"
            name="months"
            min={1}
            max={120}
            required
            value={months}
            onChange={(e) => setMonths(e.target.value)}
          />
        </Field>
        <Field label="Première paie retenue">
          <Input
            type="month"
            name="startMonth"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        {withRate && (
          <Field label="Intérêt total (%)" hint="0 si aucun. À vérifier avec votre comptable.">
            <Input
              name="rate"
              inputMode="decimal"
              required
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </Field>
        )}
      </div>
      {terms && start && (
        <p className="tnum text-[13.5px] text-neutral-700" role="status">
          {formatMoney(terms.monthly)} par mois à partir de {monthLabel(start)}, soit{' '}
          {formatMoney(terms.total)} à rembourser.
        </p>
      )}
    </>
  );
}
