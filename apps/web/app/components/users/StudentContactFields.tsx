import { CONTACT_RELATIONS, formatPhone, type StudentContact } from '@sge/shared';
import { Field, Input, Select } from '~/components/ui';

const ROWS = [1, 2];

/** Personnes à joindre pour l'élève : deux lignes, chacune enregistrée si elle a un nom. */
export function StudentContactFields({ contacts = [] }: { contacts?: StudentContact[] }) {
  return ROWS.map((row) => {
    const contact = contacts[row - 1];
    return (
      <fieldset key={row} className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-[11px] tracking-[.1em] text-accent-700 uppercase">
          {row === 1 ? 'Parent à joindre' : 'Autre parent, facultatif'}
        </legend>
        <Field label="Nom complet" className="sm:col-span-2">
          <Input name={`contact${row}-name`} defaultValue={contact?.name} maxLength={120} />
        </Field>
        <Field label="Lien">
          <Select
            name={`contact${row}-relation`}
            defaultValue={contact?.relation ?? (row === 1 ? 'Mère' : 'Père')}
          >
            {CONTACT_RELATIONS.map((relation) => (
              <option key={relation}>{relation}</option>
            ))}
          </Select>
        </Field>
        <Field label="Téléphone">
          <Input
            name={`contact${row}-phone`}
            inputMode="tel"
            defaultValue={contact && formatPhone(contact.phone)}
          />
        </Field>
      </fieldset>
    );
  });
}
