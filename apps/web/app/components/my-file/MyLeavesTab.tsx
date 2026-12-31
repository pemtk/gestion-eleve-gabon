import { Form } from 'react-router';
import { PENDING_LEAVE, daysLabel, type MyLeaves } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { LeaveBalanceKpis } from '~/components/leave/LeaveBalanceKpis';
import { LeaveForm } from '~/components/leave/LeaveForm';
import { Button, Section, Tag, toneOf } from '~/components/ui';
import { dateLabel } from '~/lib/date';

/** Solde, demandes de congé et leur réponse ; une demande se retire tant que l'école n'a pas décidé. */
export function MyLeavesTab({ data: { balance, leaves, settings } }: { data: MyLeaves }) {
  return (
    <>
      <LeaveBalanceKpis balance={balance} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Section title="Mes demandes">
          {!leaves.length && <EmptyState icon="calendar" title="Aucune demande" />}
          <ul>
            {leaves.map((leave) => (
              <li
                key={leave.id}
                className="tnum flex flex-wrap items-start gap-3 border-b border-divider py-3 text-[14px] last:border-b-0"
              >
                <div className="min-w-[200px] flex-1">
                  <span className="font-semibold">{leave.type}</span>
                  <span className="block">
                    {leave.startDate === leave.endDate
                      ? dateLabel(leave.startDate)
                      : `${dateLabel(leave.startDate)} au ${dateLabel(leave.endDate)}`}{' '}
                    · {daysLabel(leave.days)}
                  </span>
                  {leave.decisionNote && (
                    <span className="block text-[12.5px] text-neutral-700">
                      {leave.decisionNote}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Tag tone={toneOf(leave.status)}>{leave.status}</Tag>
                  {PENDING_LEAVE.includes(leave.status) && (
                    <Form method="post">
                      <input type="hidden" name="intent" value="cancelLeave" />
                      <input type="hidden" name="id" value={leave.id} />
                      <Button type="submit" variant="ghost">
                        Retirer
                      </Button>
                    </Form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Section>
        <LeaveForm
          key={leaves.length}
          settings={settings}
          hint="Si un justificatif est nécessaire, remettez-le à l’administration."
          submitLabel="Envoyer la demande"
        />
      </div>
    </>
  );
}
