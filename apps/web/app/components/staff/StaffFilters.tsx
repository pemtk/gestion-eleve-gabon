import { Form } from 'react-router';
import { STAFF_CATEGORIES, STAFF_STATUSES, type Campus } from '@sge/shared';
import { Button, Field, Input, Select } from '~/components/ui';

export interface StaffFilterValues {
  q: string;
  category: string;
  status: string;
  campusId: string;
  archived: boolean;
}

/** Recherche et filtres de la liste du personnel (état dans l'adresse de la page). */
export function StaffFilters({
  values,
  campuses,
}: {
  values: StaffFilterValues;
  campuses: Campus[];
}) {
  return (
    <Form
      method="get"
      key={JSON.stringify(values)}
      className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_auto]"
    >
      <Field label="Nom ou matricule">
        <Input type="search" name="q" defaultValue={values.q} />
      </Field>
      <Field label="Catégorie">
        <Select name="category" defaultValue={values.category}>
          <option value="">Toutes</option>
          {STAFF_CATEGORIES.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </Select>
      </Field>
      <Field label="Campus">
        <Select name="campusId" defaultValue={values.campusId}>
          <option value="">Tous</option>
          {campuses.map((campus) => (
            <option key={campus.id} value={campus.id}>
              {campus.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Statut">
        <Select name="status" defaultValue={values.archived ? 'Parti' : values.status}>
          <option value="">En poste</option>
          {STAFF_STATUSES.map((status) => (
            <option key={status}>{status}</option>
          ))}
          <option value="Parti">Partis (archivés)</option>
        </Select>
      </Field>
      <Button type="submit" variant="secondary" icon="search">
        Filtrer
      </Button>
    </Form>
  );
}
