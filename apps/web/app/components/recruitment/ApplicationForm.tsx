import { Form, useNavigation } from 'react-router';
import type { ApplicationDetail, JobOpening } from '@sge/shared';
import { Button, Field, Input, Select, Textarea } from '~/components/ui';

/** Enregistrement ou correction d'une candidature reçue par l'école. */
export function ApplicationForm({
  openings,
  application,
  today,
}: {
  openings: JobOpening[];
  application?: ApplicationDetail;
  today: string;
}) {
  const busy = useNavigation().state !== 'idle';
  const choices = openings.filter(
    (opening) => !opening.closedAt || opening.id === application?.openingId,
  );
  return (
    <Form method="post" className="flex flex-col gap-3">
      <input
        type="hidden"
        name="intent"
        value={application ? 'updateApplication' : 'application'}
      />
      <Field label="Poste">
        <Select name="openingId" defaultValue={application?.openingId ?? choices[0]?.id ?? ''}>
          <option value="">Candidature spontanée</option>
          {choices.map((opening) => (
            <option key={opening.id} value={opening.id}>
              {opening.title}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nom">
          <Input name="lastName" defaultValue={application?.lastName} required maxLength={100} />
        </Field>
        <Field label="Prénom">
          <Input name="firstName" defaultValue={application?.firstName} required maxLength={100} />
        </Field>
        <Field label="Téléphone">
          <Input name="phone" inputMode="tel" defaultValue={application?.phone} />
        </Field>
        <Field label="E-mail">
          <Input type="email" name="email" defaultValue={application?.email} />
        </Field>
        <Field label="Reçue le">
          <Input
            type="date"
            name="receivedOn"
            defaultValue={application?.receivedOn ?? today}
            required
          />
        </Field>
        <Field label="Origine (facultatif)">
          <Input
            name="source"
            defaultValue={application?.source}
            placeholder="Ex. Annonce"
            maxLength={120}
          />
        </Field>
      </div>
      <Field label="Remarques (facultatif)">
        <Textarea name="note" defaultValue={application?.note} maxLength={2000} />
      </Field>
      <Button type="submit" icon={application ? 'check' : 'plus'} disabled={busy}>
        {application ? 'Enregistrer' : 'Ajouter la candidature'}
      </Button>
    </Form>
  );
}
