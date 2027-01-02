import { Field, Input, Select } from '~/components/ui';
import type { ClassRow, StudentRow } from '~/lib/types';

/** Choix d'une classe de l'école. */
export function ClassField({
  classes,
  defaultValue,
}: {
  classes: ClassRow[];
  defaultValue?: string;
}) {
  return (
    <Field label="Classe">
      <Select name="classId" defaultValue={defaultValue ?? ''} required>
        <option value="" disabled>
          Choisir
        </option>
        {classes.map((row) => (
          <option key={row.id} value={row.id}>
            {row.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Champs de la fiche d'un élève, pour la création comme pour la correction. */
export function StudentFields({ classes, student }: { classes: ClassRow[]; student?: StudentRow }) {
  return (
    <>
      <Field label="Nom">
        <Input
          name="lastName"
          defaultValue={student?.lastName}
          placeholder="Ex. Mboumba"
          required
        />
      </Field>
      <Field label="Prénom">
        <Input name="firstName" defaultValue={student?.firstName} placeholder="Ex. Ruth" required />
      </Field>
      <Field
        label="Téléphone"
        hint={student ? 'Ce numéro sert à se connecter : prévenez l’élève s’il change.' : undefined}
      >
        <Input
          name="phone"
          inputMode="tel"
          defaultValue={student?.phone ?? ''}
          placeholder="Ex. +236 70 12 34 56"
          required
        />
      </Field>
      <ClassField classes={classes} defaultValue={student?.classId} />
    </>
  );
}
