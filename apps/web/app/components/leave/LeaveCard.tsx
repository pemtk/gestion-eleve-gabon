import { useState } from 'react';
import { Form, Link } from 'react-router';
import { PENDING_LEAVE, daysLabel, type StaffLeave } from '@sge/shared';
import { Button, Dialog, Field, Input, Section, Tag, toneOf } from '~/components/ui';
import { dateLabel, dayLabel } from '~/lib/date';
import { useSchoolAccess } from '~/lib/school-access';

const REASONED = { refuse: 'Refuser', cancel: 'Annuler le congé' } as const;

/** Un congé : dates, durée, solde et étapes possibles selon les droits de la personne connectée. */
export function LeaveCard({
  leave,
  reviewRequired,
  showName = true,
}: {
  leave: StaffLeave;
  reviewRequired: boolean;
  showName?: boolean;
}) {
  const { can } = useSchoolAccess();
  const [asking, setAsking] = useState<keyof typeof REASONED | null>(null);
  const pending = PENDING_LEAVE.includes(leave.status);
  const approver = can('leave.approve');
  const canReview = leave.status === 'Demandé';
  const canApprove = approver && pending && !(reviewRequired && canReview);
  const short = pending && leave.deducts && leave.remaining < leave.days;
  const by = [
    leave.createdBy && `Demandé par ${leave.createdBy} le ${dayLabel(leave.createdAt)}`,
    leave.reviewedBy && `vérifié par ${leave.reviewedBy}`,
    leave.decidedBy && `${leave.status.toLowerCase()} par ${leave.decidedBy}`,
  ].filter(Boolean);
  const step = (intent: string, label: string, primary = false) => (
    <Form method="post">
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="id" value={leave.id} />
      <Button type="submit" variant={primary ? 'primary' : 'secondary'}>
        {label}
      </Button>
    </Form>
  );
  return (
    <Section>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px]">
            {showName ? (
              <Link to={`/ecole/personnel/${leave.staffId}?tab=conges`}>{leave.staffName}</Link>
            ) : (
              leave.type
            )}
          </h2>
          <p className="tnum text-[14px]">
            {showName && `${leave.type} · `}
            {leave.startDate === leave.endDate
              ? dateLabel(leave.startDate)
              : `${dateLabel(leave.startDate)} au ${dateLabel(leave.endDate)}`}{' '}
            · {daysLabel(leave.days)}
          </p>
        </div>
        <Tag tone={toneOf(leave.status)}>{leave.status}</Tag>
      </div>
      {leave.reason && <p className="mt-2 text-[13.5px]">{leave.reason}</p>}
      {leave.decisionNote && <p className="mt-2 text-[13.5px]">Décision : {leave.decisionNote}</p>}
      {pending && leave.deducts && (
        <p className={`tnum mt-2 text-[13.5px] ${short ? 'text-accent-800' : 'text-neutral-700'}`}>
          Solde actuel : {daysLabel(leave.remaining)}
          {short && ', insuffisant pour ce congé'}
        </p>
      )}
      <p className="tnum mt-2 text-[12.5px] text-neutral-600">{by.join(' · ')}</p>
      {(pending || (leave.status === 'Approuvé' && approver)) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canApprove && step('approve', 'Approuver', true)}
          {canReview && step('review', 'Marquer vérifié')}
          {approver && pending && (
            <Button variant="secondary" onClick={() => setAsking('refuse')}>
              Refuser
            </Button>
          )}
          {approver && !pending && (
            <Button variant="secondary" onClick={() => setAsking('cancel')}>
              Annuler le congé
            </Button>
          )}
        </div>
      )}
      <Dialog
        open={!!asking}
        title={asking ? `${REASONED[asking]} : ${leave.staffName}` : ''}
        onClose={() => setAsking(null)}
      >
        {asking && (
          <Form
            method="post"
            className="flex flex-col gap-3"
            onSubmit={() => setTimeout(() => setAsking(null), 0)}
          >
            <input type="hidden" name="intent" value={asking} />
            <input type="hidden" name="id" value={leave.id} />
            <Field label="Motif">
              <Input name="note" required maxLength={300} />
            </Field>
            <Button type="submit">Confirmer</Button>
          </Form>
        )}
      </Dialog>
    </Section>
  );
}
