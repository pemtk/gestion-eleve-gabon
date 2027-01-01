import { Form, useNavigation } from 'react-router';
import { formatMoney, monthLabel, type LoanDetail } from '@sge/shared';
import { Button, Section } from '~/components/ui';
import { useSchoolAccess } from '~/lib/school-access';
import { ReasonButton } from '../payments/ReasonButton';
import { paymentText } from '../payments/payment-text';

const ROW = 'tnum flex items-center gap-3 border-b border-divider py-2.5 text-[14px]';

function DeferButton({ month, deferred }: { month: string; deferred: boolean }) {
  const busy = useNavigation().state !== 'idle';
  return (
    <Form method="post">
      <input type="hidden" name="intent" value="defer" />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="deferred" value={String(!deferred)} />
      <Button
        type="submit"
        variant="ghost"
        disabled={busy}
        aria-label={`${deferred ? 'Rétablir' : 'Reporter'} ${monthLabel(month)}`}
      >
        {deferred ? 'Rétablir' : 'Reporter'}
      </Button>
    </Form>
  );
}

/** Remboursements enregistrés et échéances à venir. Un mois reporté allonge la durée. */
export function LoanFollowUp({ loan }: { loan: LoanDetail }) {
  const { can } = useSchoolAccess();
  const approver = can('loans.approve');
  return (
    <>
      {loan.repayments.length > 0 && (
        <Section title="Remboursements">
          <ul>
            {loan.repayments.map((line) => (
              <li key={line.id} className={ROW}>
                <div className="min-w-0 flex-1">
                  <span className={line.cancelledAt ? 'line-through' : 'font-semibold'}>
                    {formatMoney(line.amount)}
                  </span>
                  <span className="block text-[12.5px] text-neutral-600">
                    {line.month
                      ? `Retenue sur la paie de ${monthLabel(line.month)}`
                      : line.payment && paymentText(line.payment)}
                  </span>
                  {!line.settled && (
                    <span className="block text-[12.5px] text-neutral-700">
                      Prévue : comptera à la clôture de cette paie
                    </span>
                  )}
                  {line.cancelledAt && (
                    <span className="block text-[12.5px] text-neutral-700">
                      Annulé : {line.cancelReason}
                    </span>
                  )}
                </div>
                {!line.settled && line.month && approver && (
                  <DeferButton month={line.month} deferred={false} />
                )}
                {!line.month && !line.cancelledAt && can('payments.write') && (
                  <ReasonButton
                    label="Annuler"
                    title={`Annuler le remboursement de ${formatMoney(line.amount)}`}
                    intent="cancelRepayment"
                    id={line.id}
                  />
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {loan.schedule.length > 0 && (
        <Section title="Échéancier">
          <ul>
            {loan.schedule.map((line) => (
              <li key={line.month} className={ROW}>
                <span className="min-w-0 flex-1 first-letter:uppercase">
                  {monthLabel(line.month)}
                </span>
                {line.deferred ? 'Reporté' : formatMoney(line.amount)}
                {approver && <DeferButton month={line.month} deferred={line.deferred} />}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
