import { SEXES, formatPhone, todayIso } from '@sge/shared';
import { Field, Input, Select } from '~/components/ui';
import type { ClassRow, StudentRow } from '~/lib/types';
import { StudentContactFields } from './StudentContactFields';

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

/** Champs de la fiche d'un élève, pour la création comme pour la correction. Le téléphone de l'élève est facultatif. */
export function StudentFields({ classes, student }: { classes: ClassRow[]; student?: StudentRow }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nom">
          <Input name="lastName" defaultValue={student?.lastName} required />
        </Field>
        <Field label="Prénom">
          <Input name="firstName" defaultValue={student?.firstName} required />
        </Field>
        <ClassField classes={classes} defaultValue={student?.classId} />
        <Field label="Matricule" hint={student ? undefined : 'Vide : numéro automatique.'}>
          <Input name="number" defaultValue={student?.number} maxLength={30} />
        </Field>
        <Field label="Sexe">
          <Select name="sex" defaultValue={student?.sex ?? ''}>
            <option value="">Non précisé</option>
            {Object.entries(SEXES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date de naissance">
          <Input
            name="birthDate"
            type="date"
            defaultValue={student?.birthDate}
            max={todayIso()}
            className="tnum"
          />
        </Field>
        <Field label="Lieu de naissance">
          <Input name="birthPlace" defaultValue={student?.birthPlace} maxLength={120} />
        </Field>
        <Field label="Adresse">
          <Input name="address" defaultValue={student?.address} maxLength={300} />
        </Field>
      </div>
      <StudentContactFields contacts={student?.contacts} />
      <Field
        label="Téléphone de l’élève, facultatif"
        hint={
          student?.phone
            ? 'Il sert à se connecter : prévenez l’élève s’il change. L’effacer ferme son compte.'
            : 'À remplir seulement si l’élève a son propre téléphone : il reçoit alors un compte.'
        }
      >
        <Input
          name="phone"
          inputMode="tel"
          defaultValue={student?.phone ? formatPhone(student.phone) : ''}
        />
      </Field>
    </>
  );
}
