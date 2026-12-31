import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { durationLabel, type TeachingHoursRow, type TeachingSession } from '@sge/shared';
import { Button, Dialog, Field, Input, LinkButton, Section } from '~/components/ui';
import { SessionRow } from './SessionRow';

/** Mois d'un enseignant : suivi de chaque cours, puis validation des heures dues. */
export function TeacherHours({
  row,
  sessions,
  teachers,
  month,
  today,
}: {
  row: TeachingHoursRow;
  sessions: TeachingSession[];
  teachers: { id: string; name: string }[];
  month: string;
  today: string;
}) {
  const busy = useNavigation().state !== 'idle';
  const [reopening, setReopening] = useState(false);
  const toValidate = row.done - row.validated;
  const target = (
    <>
      <input type="hidden" name="teacherId" value={row.teacherId} />
      <input type="hidden" name="month" value={month} />
    </>
  );
  return (
    <Section
      title={row.name}
      note={
        <span className="tnum">
          {durationLabel(row.planned)} prévues · {durationLabel(row.done)} données ·{' '}
          {durationLabel(row.validated)} validées
        </span>
      }
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {row.toRecord > 0 && (
          <Form method="post">
            <input type="hidden" name="intent" value="recordAll" />
            {target}
            <Button type="submit" variant="secondary" disabled={busy}>
              Marquer donnés les {row.toRecord} cours passés sans suivi
            </Button>
          </Form>
        )}
        {toValidate > 0 && (
          <Form method="post">
            <input type="hidden" name="intent" value="validate" />
            {target}
            <Button type="submit" icon="check" disabled={busy}>
              Valider {durationLabel(toValidate)}
            </Button>
          </Form>
        )}
        {row.validated > 0 && (
          <Button variant="secondary" onClick={() => setReopening(true)}>
            Rouvrir la validation
          </Button>
        )}
        <LinkButton variant="ghost" to={`/ecole/heures?mois=${month}`}>
          Fermer
        </LinkButton>
      </div>
      <ul>
        {sessions.map((session) => (
          <SessionRow
            key={`${session.entryId}${session.date}${session.status}`}
            session={session}
            teacherId={row.teacherId}
            teachers={teachers}
            today={today}
          />
        ))}
      </ul>
      <Dialog
        open={reopening}
        title={`Rouvrir les heures de ${row.name}`}
        onClose={() => setReopening(false)}
      >
        {reopening && (
          <Form
            method="post"
            className="flex flex-col gap-3"
            onSubmit={() => setTimeout(() => setReopening(false), 0)}
          >
            <input type="hidden" name="intent" value="reopen" />
            {target}
            <Field label="Motif" hint="Il est conservé dans le journal d’audit.">
              <Input name="reason" required maxLength={300} />
            </Field>
            <Button type="submit">Rouvrir</Button>
          </Form>
        )}
      </Dialog>
    </Section>
  );
}
