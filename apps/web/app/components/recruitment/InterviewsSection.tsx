import { Form, useNavigation } from 'react-router';
import type { Interview } from '@sge/shared';
import { Button, Field, Input, Section, Select, Textarea } from '~/components/ui';
import { dateLabel } from '~/lib/date';

const RATINGS = ['1 · Insuffisant', '2 · Fragile', '3 · Correct', '4 · Bon', '5 · Excellent'];

function InterviewItem({ interview, editable }: { interview: Interview; editable: boolean }) {
  const rated = interview.rating !== null;
  return (
    <li className="border-b border-divider py-3 text-[14px]">
      <div className="tnum flex flex-wrap items-baseline justify-between gap-2">
        <span>
          {dateLabel(interview.date)} à {interview.time}
        </span>
        <span className="text-[12px] text-neutral-600">
          {rated ? RATINGS[interview.rating! - 1] : 'À venir ou à évaluer'}
        </span>
      </div>
      <p className="text-[12.5px] text-neutral-600">
        {[interview.place, interview.interviewers].filter(Boolean).join(' · ')}
      </p>
      {rated && <p className="mt-1 whitespace-pre-line">{interview.summary}</p>}
      {editable && !rated && (
        <div className="mt-2 flex flex-col gap-2">
          <Form method="post" className="flex flex-col gap-2">
            <input type="hidden" name="intent" value="rate" />
            <input type="hidden" name="id" value={interview.id} />
            <Field label="Évaluation">
              <Select name="rating" defaultValue="3">
                {RATINGS.map((label, index) => (
                  <option key={label} value={index + 1}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Compte rendu">
              <Textarea name="summary" required maxLength={2000} />
            </Field>
            <Button type="submit" variant="secondary">
              Enregistrer l’évaluation
            </Button>
          </Form>
          <Form method="post" className="self-start">
            <input type="hidden" name="intent" value="cancelInterview" />
            <input type="hidden" name="id" value={interview.id} />
            <Button type="submit" variant="ghost">
              Annuler cet entretien
            </Button>
          </Form>
        </div>
      )}
    </li>
  );
}

/** Entretiens d'une candidature : prévoir, évaluer, annuler. */
export function InterviewsSection({
  interviews,
  editable,
  canPlan,
}: {
  interviews: Interview[];
  editable: boolean;
  canPlan: boolean;
}) {
  const busy = useNavigation().state !== 'idle';
  return (
    <Section title="Entretiens">
      {!interviews.length && (
        <p className="text-[14px] text-neutral-700">Aucun entretien pour l’instant.</p>
      )}
      <ul>
        {interviews.map((interview) => (
          <InterviewItem key={interview.id} interview={interview} editable={editable} />
        ))}
      </ul>
      {canPlan && (
        <Form method="post" key={interviews.length} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="intent" value="interview" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date">
              <Input type="date" name="date" required />
            </Field>
            <Field label="Heure">
              <Input type="time" name="time" required />
            </Field>
            <Field label="Lieu (facultatif)">
              <Input name="place" maxLength={120} />
            </Field>
            <Field label="Mené par (facultatif)">
              <Input name="interviewers" maxLength={200} />
            </Field>
          </div>
          <Button type="submit" icon="calendar-plus" disabled={busy}>
            Prévoir un entretien
          </Button>
        </Form>
      )}
    </Section>
  );
}
