import { Form, useNavigation } from 'react-router';
import {
  STAFF_CATEGORIES,
  STAFF_STATUSES,
  type StaffMember,
  type StaffStructure,
} from '@sge/shared';
import { useSchoolAccess } from '~/lib/school-access';
import { Button, Field, Input, LinkButton, Section, Select } from '~/components/ui';

interface Choice {
  id: string;
  name: string;
}

function ChoiceField({
  label,
  name,
  choices,
  value,
  hint,
}: {
  label: string;
  name: string;
  choices: Choice[];
  value?: string | null;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <Select name={name} defaultValue={value ?? ''}>
        <option value="">Non renseigné</option>
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Formulaire d'un dossier du personnel (création ou modification), sans aucune donnée de rémunération. */
export function StaffForm({
  structure,
  member,
  readOnly = false,
}: {
  structure: StaffStructure;
  member?: StaffMember;
  readOnly?: boolean;
}) {
  const { campusId } = useSchoolAccess();
  const archived = !!member?.archivedAt;
  const busy = useNavigation().state !== 'idle';
  const grid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3';
  return (
    <Form method="post" className="flex flex-col gap-5">
      <input type="hidden" name="intent" value={member ? 'update' : 'create'} />
      <Section title="Poste">
        <div className={grid}>
          <Field label="Fonction">
            <Input name="jobTitle" defaultValue={member?.jobTitle} required maxLength={120} />
          </Field>
          <Field label="Catégorie">
            <Select name="category" defaultValue={member?.category ?? 'Enseignant'}>
              {STAFF_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </Select>
          </Field>
          <Field label="Statut">
            <Select name="status" defaultValue={member?.status ?? 'Actif'}>
              {(archived ? ['Parti'] : STAFF_STATUSES).map((status) => (
                <option key={status}>{status}</option>
              ))}
            </Select>
          </Field>
          <Field
            label="Matricule"
            hint={member ? undefined : 'Laissez vide pour un numéro automatique.'}
          >
            <Input name="number" defaultValue={member?.number} maxLength={30} />
          </Field>
          <Field label="Date de recrutement">
            <Input type="date" name="hiredOn" defaultValue={member?.hiredOn ?? ''} />
          </Field>
          <ChoiceField
            label="Campus"
            name="campusId"
            choices={structure.campuses}
            value={member ? member.campusId : campusId}
          />
          <ChoiceField
            label="Département"
            name="departmentId"
            choices={structure.departments}
            value={member?.departmentId}
          />
          <ChoiceField
            label="Responsable hiérarchique"
            name="managerId"
            choices={structure.managers.filter((manager) => manager.id !== member?.id)}
            value={member?.managerId}
          />
          {member?.teacherId ? (
            <input type="hidden" name="teacherId" value={member.teacherId} />
          ) : (
            structure.freeTeachers.length > 0 && (
              <ChoiceField
                label="Compte enseignant"
                name="teacherId"
                choices={structure.freeTeachers}
                hint="S’il enseigne et a déjà un compte dans l’école."
              />
            )
          )}
        </div>
      </Section>
      <Section title="Identité et coordonnées">
        <div className={grid}>
          <Field label="Nom">
            <Input name="lastName" defaultValue={member?.lastName} required maxLength={100} />
          </Field>
          <Field label="Prénom">
            <Input name="firstName" defaultValue={member?.firstName} required maxLength={100} />
          </Field>
          <Field label="Date de naissance">
            <Input type="date" name="birthDate" defaultValue={member?.birthDate ?? ''} />
          </Field>
          <Field label="Nationalité">
            <Input name="nationality" defaultValue={member?.nationality} maxLength={60} />
          </Field>
          <Field label="Téléphone">
            <Input name="phone" inputMode="tel" defaultValue={member?.phone} />
          </Field>
          <Field label="E-mail">
            <Input type="email" name="email" defaultValue={member?.email} />
          </Field>
          <Field label="Adresse" className="sm:col-span-2 lg:col-span-3">
            <Input name="address" defaultValue={member?.address} maxLength={300} />
          </Field>
          <Field label="Personne à prévenir en cas d’urgence">
            <Input name="emergencyName" defaultValue={member?.emergencyName} maxLength={120} />
          </Field>
          <Field label="Téléphone de cette personne">
            <Input name="emergencyPhone" inputMode="tel" defaultValue={member?.emergencyPhone} />
          </Field>
        </div>
      </Section>
      {member && !readOnly && (
        <Field label="Motif du changement (facultatif)" hint="Conservé dans l’historique.">
          <Input name="reason" placeholder="Ex. Promotion au 1er janvier" maxLength={300} />
        </Field>
      )}
      {!readOnly && (
        <div className="flex justify-end gap-2">
          {!member && (
            <LinkButton variant="secondary" to="/ecole/personnel">
              Annuler
            </LinkButton>
          )}
          <Button type="submit" icon="check" disabled={busy}>
            {member ? 'Enregistrer' : 'Créer le dossier'}
          </Button>
        </div>
      )}
    </Form>
  );
}
