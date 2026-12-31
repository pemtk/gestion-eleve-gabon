import {
  STAFF_CATEGORIES,
  STAFF_IMPORT_COLUMNS,
  sameKey,
  type StaffImportField,
  type StaffImportRow,
  type StaffStructure,
} from '@sge/shared';
import { Button, Field, Input, Select } from '~/components/ui';

interface Props {
  row: StaffImportRow;
  structure: StaffStructure;
  onCancel: () => void;
  onSave: (patch: Partial<Record<StaffImportField, string>>) => void;
}

/** Correction d'une ligne du fichier : toutes ses colonnes, avec les choix de l'école pour les listes. */
export function StaffImportRowEditor({ row, structure, onCancel, onSave }: Props) {
  const choices: Partial<Record<StaffImportField, readonly string[]>> = {
    category: STAFF_CATEGORIES,
    campus: structure.campuses.map((campus) => campus.name),
    department: structure.departments.map((department) => department.name),
  };
  return (
    <form
      className="mt-3 flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {STAFF_IMPORT_COLUMNS.map((column) => {
          const { key, label } = column;
          const required = 'required' in column;
          const options = choices[key];
          return (
            <Field
              key={key}
              label={required ? `${label} (obligatoire)` : label}
              hint={!options && 'hint' in column ? column.hint : undefined}
            >
              {options ? (
                <Select
                  name={key}
                  defaultValue={options.find((name) => sameKey(name) === sameKey(row[key])) ?? ''}
                  required={required}
                >
                  <option value="">{required ? 'Choisissez' : 'Non renseigné'}</option>
                  {options.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </Select>
              ) : (
                <Input name={key} defaultValue={row[key]} required={required} maxLength={300} />
              )}
            </Field>
          );
        })}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" variant="secondary" icon="check">
          Valider la correction
        </Button>
      </div>
    </form>
  );
}
