import { useState } from 'react';
import { Form } from 'react-router';
import { formatMoney, type StaffContract } from '@sge/shared';
import { Button, Dialog, Field, Input, Section, Tag, toneOf } from '~/components/ui';
import { dateLabel } from '~/lib/date';

/** Un contrat avec sa rémunération et l'action possible à son stade : signer, supprimer ou rompre. */
export function ContractCard({
  contract,
  editable,
  today,
}: {
  contract: StaffContract;
  editable: boolean;
  today: string;
}) {
  const [ending, setEnding] = useState(false);
  const pay = [
    contract.baseSalary && `${formatMoney(contract.baseSalary)} par mois`,
    contract.hourlyRate && `${formatMoney(contract.hourlyRate)} par heure`,
  ].filter(Boolean);
  const canEnd =
    contract.signedOn && !contract.terminatedOn && !(contract.endDate && contract.endDate < today);
  return (
    <Section>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 text-[21px]">
          {contract.type} <span className="text-[14px] text-neutral-600">{contract.reference}</span>
        </h2>
        <Tag tone={toneOf(contract.state)}>{contract.state}</Tag>
      </div>
      <dl className="tnum mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
        <dt className="text-neutral-700">Période</dt>
        <dd>
          {dateLabel(contract.startDate)}
          {contract.endDate ? ` au ${dateLabel(contract.endDate)}` : ', sans date de fin'}
        </dd>
        <dt className="text-neutral-700">Rémunération</dt>
        <dd>{pay.join(' + ')}</dd>
        {contract.signedOn && (
          <>
            <dt className="text-neutral-700">Signé le</dt>
            <dd>{dateLabel(contract.signedOn)}</dd>
          </>
        )}
        {contract.terminatedOn && (
          <>
            <dt className="text-neutral-700">Rompu le</dt>
            <dd>
              {dateLabel(contract.terminatedOn)} ({contract.endReason})
            </dd>
          </>
        )}
        {contract.conditions && (
          <>
            <dt className="text-neutral-700">Conditions</dt>
            <dd className="whitespace-pre-line">{contract.conditions}</dd>
          </>
        )}
      </dl>
      {editable && !contract.signedOn && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Form method="post" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="intent" value="sign" />
            <input type="hidden" name="id" value={contract.id} />
            <Field label="Date de signature">
              <Input type="date" name="signedOn" max={today} defaultValue={today} required />
            </Field>
            <Button type="submit" icon="check">
              Marquer comme signé
            </Button>
          </Form>
          <Form method="post">
            <input type="hidden" name="intent" value="removeContract" />
            <input type="hidden" name="id" value={contract.id} />
            <Button type="submit" variant="secondary">
              Supprimer
            </Button>
          </Form>
        </div>
      )}
      {editable && canEnd && (
        <Button variant="secondary" className="mt-4" onClick={() => setEnding(true)}>
          Rompre le contrat
        </Button>
      )}
      <Dialog open={ending} title="Rompre le contrat" onClose={() => setEnding(false)}>
        <Form method="post" className="flex flex-col gap-3" onSubmit={() => setEnding(false)}>
          <input type="hidden" name="intent" value="terminate" />
          <input type="hidden" name="id" value={contract.id} />
          <Field label="Date de rupture">
            <Input
              type="date"
              name="terminatedOn"
              min={contract.startDate}
              max={contract.endDate ?? undefined}
              required
            />
          </Field>
          <Field label="Motif">
            <Input name="reason" required maxLength={300} />
          </Field>
          <Button type="submit">Confirmer la rupture</Button>
        </Form>
      </Dialog>
    </Section>
  );
}
