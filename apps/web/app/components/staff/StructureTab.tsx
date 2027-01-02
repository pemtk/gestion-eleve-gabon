import { Form } from 'react-router';
import { plural, type StaffStructure } from '@sge/shared';
import { CampusEditButton, CampusFields } from './CampusEditor';
import { Button, Field, Input, Section } from '~/components/ui';

/** Ligne d'un campus ou d'un département ; seul un élément sans personnel actif propose sa suppression. */
function StructureRow({
  id,
  name,
  detail,
  staffCount,
  intent,
  action,
}: {
  id: string;
  name: string;
  detail?: string;
  staffCount: number;
  intent: string;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-divider py-2.5 text-[14px]">
      <div className="min-w-0 flex-1">
        {name}
        {detail && <span className="block text-[12px] text-neutral-600">{detail}</span>}
      </div>
      <span className="tnum text-[13px] text-neutral-700">{plural(staffCount, 'personne')}</span>
      {action}
      {staffCount === 0 && (
        <Form method="post">
          <input type="hidden" name="intent" value={intent} />
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="ghost" aria-label={`Supprimer ${name}`}>
            Supprimer
          </Button>
        </Form>
      )}
    </li>
  );
}

/** Campus et départements de l'établissement. */
export function StructureTab({ structure }: { structure: StaffStructure }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Section title="Campus">
        <ul className="mb-4">
          {structure.campuses.map((campus) => (
            <StructureRow
              key={campus.id}
              {...campus}
              detail={[
                campus.managerName && `Responsable : ${campus.managerName}`,
                campus.city,
                campus.address,
                campus.phone,
              ]
                .filter(Boolean)
                .join(' · ')}
              intent="removeCampus"
              action={<CampusEditButton campus={campus} managers={structure.managers} />}
            />
          ))}
        </ul>
        <Form method="post" key={structure.campuses.length} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="intent" value="campus" />
          <CampusFields managers={structure.managers} />
          <Button type="submit" icon="plus" className="sm:col-span-2">
            Ajouter le campus
          </Button>
        </Form>
      </Section>
      <Section title="Départements">
        <ul className="mb-4">
          {structure.departments.map((department) => (
            <StructureRow key={department.id} {...department} intent="removeDepartment" />
          ))}
        </ul>
        <Form method="post" key={structure.departments.length} className="flex flex-col gap-3">
          <input type="hidden" name="intent" value="department" />
          <Field label="Nom du département">
            <Input name="name" required maxLength={100} />
          </Field>
          <Button type="submit" icon="plus">
            Ajouter le département
          </Button>
        </Form>
      </Section>
    </div>
  );
}
