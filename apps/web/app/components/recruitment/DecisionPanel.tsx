import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { APPLICATION_ENDS, APPLICATION_STEPS, type ApplicationDetail } from '@sge/shared';
import { Button, Field, Section, Select, Tag, Textarea, toneOf } from '~/components/ui';
import { dayLabel } from '~/lib/date';

const CHOICES = [...APPLICATION_STEPS, ...APPLICATION_ENDS];

/** Étape de la candidature et décision de l'école. */
export function DecisionPanel({ application }: { application: ApplicationDetail }) {
  const { status, decidedAt, decidedBy, decisionNote } = application;
  const next =
    CHOICES[CHOICES.indexOf(status as (typeof CHOICES)[number]) + 1] ?? APPLICATION_STEPS[0];
  const [choice, setChoice] = useState<string>(status === 'Retenue' ? 'Refusée' : next);
  const busy = useNavigation().state !== 'idle';
  return (
    <Section title="Décision" note={<Tag tone={toneOf(status)}>{status}</Tag>}>
      {decidedAt && (
        <p className="text-[13px] text-neutral-700">
          Dernière décision le {dayLabel(decidedAt)}
          {decidedBy && `, par ${decidedBy}`}
          {decisionNote && ` : ${decisionNote}`}
        </p>
      )}
      <Form method="post" className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="intent" value="decide" />
        <Field label="Nouvelle étape">
          <Select name="status" value={choice} onChange={(event) => setChoice(event.target.value)}>
            {CHOICES.filter((step) => step !== status).map((step) => (
              <option key={step}>{step}</option>
            ))}
          </Select>
        </Field>
        <Field label={choice === 'Refusée' ? 'Motif du refus' : 'Commentaire (facultatif)'}>
          <Textarea name="note" required={choice === 'Refusée'} maxLength={1000} />
        </Field>
        <Button type="submit" icon="check" disabled={busy}>
          Enregistrer la décision
        </Button>
      </Form>
    </Section>
  );
}
