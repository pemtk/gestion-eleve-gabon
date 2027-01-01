import { Form, useNavigation } from 'react-router';
import { STAFF_CATEGORIES, type JobOpening, type StaffStructure } from '@sge/shared';
import { Button, Field, Input, Select, Textarea } from '~/components/ui';

/** Poste à pourvoir : création ou modification. */
export function OpeningForm({
  structure,
  opening,
}: {
  structure: StaffStructure;
  opening?: JobOpening;
}) {
  const busy = useNavigation().state !== 'idle';
  return (
    <Form method="post" className="flex flex-col gap-3">
      <input type="hidden" name="intent" value={opening ? 'updateOpening' : 'opening'} />
      {opening && <input type="hidden" name="id" value={opening.id} />}
      <Field label="Intitulé du poste">
        <Input name="title" defaultValue={opening?.title} required maxLength={120} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Catégorie">
          <Select name="category" defaultValue={opening?.category ?? 'Enseignant'}>
            {STAFF_CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </Select>
        </Field>
        <Field label="Places à pourvoir">
          <Input
            type="number"
            name="positions"
            min={1}
            max={200}
            defaultValue={opening?.positions ?? 1}
            required
          />
        </Field>
        {(
          [
            ['Campus', 'campusId', structure.campuses],
            ['Département', 'departmentId', structure.departments],
          ] as const
        ).map(([label, name, choices]) => (
          <Field key={name} label={label}>
            <Select name={name} defaultValue={opening?.[name] ?? ''}>
              <option value="">Non précisé</option>
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.name}
                </option>
              ))}
            </Select>
          </Field>
        ))}
      </div>
      <Field label="Candidatures jusqu’au (facultatif)">
        <Input type="date" name="closesOn" defaultValue={opening?.closesOn ?? ''} />
      </Field>
      <Field label="Description (facultatif)">
        <Textarea name="description" defaultValue={opening?.description} maxLength={4000} />
      </Field>
      <Button type="submit" icon={opening ? 'check' : 'plus'} disabled={busy}>
        {opening ? 'Enregistrer' : 'Ouvrir le poste'}
      </Button>
    </Form>
  );
}
