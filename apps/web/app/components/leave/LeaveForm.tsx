import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { daysLabel, leaveDays, plural, type LeaveRules } from '@sge/shared';
import { Button, Field, Input, Section, Select, Textarea } from '~/components/ui';

/** Enregistrement d'une demande de congé, avec le nombre de jours calculé selon les jours travaillés de l'école. */
export function LeaveForm({
  settings,
  people,
  hint = 'Un justificatif s’ajoute dans l’onglet « Documents » du dossier.',
  submitLabel = 'Enregistrer la demande',
}: {
  settings: LeaveRules;
  /** Personnes proposées ; absent sur la fiche d'une personne. */
  people?: { id: string; name: string }[];
  hint?: string;
  submitLabel?: string;
}) {
  const busy = useNavigation().state !== 'idle';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const count = (holidays: LeaveRules['holidays']) =>
    leaveDays(from, to, settings.workingDays, holidays);
  const days = from && to && to >= from ? count(settings.holidays) : null;
  const excluded = days === null ? 0 : count([]) - days;
  return (
    <Section title="Nouvelle demande">
      <Form method="post" className="flex flex-col gap-3.5">
        <input type="hidden" name="intent" value="leave" />
        {people && (
          <Field label="Personne">
            <Select name="staffId" required defaultValue="">
              <option value="" disabled>
                Choisir
              </option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Type">
          <Select name="type">
            {settings.types.map((type) => (
              <option key={type.name}>{type.name}</option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Premier jour">
            <Input
              type="date"
              name="startDate"
              required
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="Dernier jour">
            <Input
              type="date"
              name="endDate"
              required
              min={from || undefined}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
        </div>
        {days !== null && (
          <p className="tnum text-[13.5px] text-neutral-700" role="status">
            {days
              ? `${daysLabel(days)} ${days >= 2 ? 'décomptés' : 'décompté'}`
              : 'Aucun jour travaillé dans cette période'}
            {excluded > 0 &&
              `, ${plural(excluded, 'jour férié non compté', 'jours fériés non comptés')}`}
          </p>
        )}
        <Field label="Motif (facultatif)" hint={hint}>
          <Textarea name="reason" maxLength={500} />
        </Field>
        <Button type="submit" icon="send" disabled={busy}>
          {submitLabel}
        </Button>
      </Form>
    </Section>
  );
}
