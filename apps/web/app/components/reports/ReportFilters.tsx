import { Form } from 'react-router';
import {
  STAFF_CATEGORIES,
  STAFF_REPORTS,
  type ReportFilter,
  type StaffReportKind,
  type StaffReportOptions,
} from '@sge/shared';
import { Button, Field, Input, Section, Select } from '~/components/ui';

/** Période et filtres d'un rapport, conservés dans l'adresse de la page. */
export function ReportFilters({
  kind,
  filter,
  options,
  today,
}: {
  kind: StaffReportKind;
  filter: ReportFilter;
  options: StaffReportOptions;
  today: string;
}) {
  const { dated } = STAFF_REPORTS[kind];
  const month = (name: 'from' | 'to', label: string) => (
    <Field label={label}>
      <Input
        type="month"
        name={name}
        required
        max={today.slice(0, 7)}
        defaultValue={filter[name]}
      />
    </Field>
  );
  const choice = (
    name: 'campusId' | 'departmentId' | 'category',
    label: string,
    all: string,
    items: { id: string; name: string }[],
  ) => (
    <Field label={label}>
      <Select name={name} defaultValue={filter[name] ?? ''}>
        <option value="">{all}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </Select>
    </Field>
  );
  return (
    <Section>
      <Form
        key={JSON.stringify([kind, filter])}
        className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(6,minmax(0,1fr))]"
      >
        <input type="hidden" name="rapport" value={kind} />
        {dated && month('from', 'Du mois de')}
        {dated && month('to', 'Au mois de')}
        {choice('campusId', 'Campus', 'Tous', options.campuses)}
        {choice('departmentId', 'Département', 'Tous', options.departments)}
        {choice(
          'category',
          'Catégorie',
          'Toutes',
          STAFF_CATEGORIES.map((name) => ({ id: name, name })),
        )}
        <Button type="submit">Afficher</Button>
      </Form>
    </Section>
  );
}
