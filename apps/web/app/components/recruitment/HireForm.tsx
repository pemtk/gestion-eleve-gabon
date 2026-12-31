import { Form, useNavigation } from 'react-router';
import { STAFF_CATEGORIES, type ApplicationDetail, type StaffStructure } from '@sge/shared';
import { Button, Field, Input, Section, Select } from '~/components/ui';

/** Embauche d'une personne retenue : crée son dossier du personnel, avec ses pièces. */
export function HireForm({
  application,
  structure,
  today,
}: {
  application: ApplicationDetail;
  structure: StaffStructure;
  today: string;
}) {
  const busy = useNavigation().state !== 'idle';
  return (
    <Section title="Embaucher" dashed>
      <p className="text-[13.5px] text-neutral-700">
        Un dossier du personnel est créé avec ses coordonnées et ses pièces. Il s’ouvre ensuite pour
        ajouter le contrat.
      </p>
      <Form method="post" className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="intent" value="hire" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fonction">
            <Input
              name="jobTitle"
              defaultValue={application.opening ?? ''}
              required
              maxLength={120}
            />
          </Field>
          <Field label="Catégorie">
            <Select name="category" defaultValue={application.category ?? 'Enseignant'}>
              {STAFF_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </Select>
          </Field>
          <Field label="Date de recrutement">
            <Input type="date" name="hiredOn" defaultValue={today} required />
          </Field>
          <Field label="Campus">
            <Select name="campusId" defaultValue={application.campusId ?? ''}>
              <option value="">Non précisé</option>
              {structure.campuses.map((campus) => (
                <option key={campus.id} value={campus.id}>
                  {campus.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Département">
            <Select name="departmentId" defaultValue={application.departmentId ?? ''}>
              <option value="">Non précisé</option>
              {structure.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" icon="user-plus" disabled={busy}>
          Créer le dossier du personnel
        </Button>
      </Form>
    </Section>
  );
}
