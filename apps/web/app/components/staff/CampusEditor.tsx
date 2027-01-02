import { useState } from 'react';
import { Form } from 'react-router';
import type { Campus, StaffStructure } from '@sge/shared';
import { Button, Dialog, Field, Input, Select } from '~/components/ui';

type Managers = StaffStructure['managers'];

/** Champs d'un campus, communs à l'ajout et à la modification. */
export function CampusFields({ campus, managers }: { campus?: Campus; managers: Managers }) {
  const current = campus?.managerId;
  return (
    <>
      <Field label="Nom du campus">
        <Input name="name" defaultValue={campus?.name} required maxLength={100} />
      </Field>
      <Field label="Ville">
        <Input name="city" defaultValue={campus?.city} maxLength={100} />
      </Field>
      <Field label="Adresse">
        <Input name="address" defaultValue={campus?.address} maxLength={300} />
      </Field>
      <Field label="Téléphone">
        <Input name="phone" inputMode="tel" defaultValue={campus?.phone} />
      </Field>
      <Field label="Responsable du campus" className="sm:col-span-2">
        <Select name="managerId" defaultValue={current ?? ''}>
          <option value="">Aucun</option>
          {/* Accès limité à un campus : le responsable actuel peut travailler sur un autre. */}
          {current && !campus.managerName && <option value={current}>Responsable actuel</option>}
          {managers.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}

/** Bouton « Modifier » d'un campus et sa boîte de dialogue. */
export function CampusEditButton({ campus, managers }: { campus: Campus; managers: Managers }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" aria-label={`Modifier ${campus.name}`} onClick={() => setOpen(true)}>
        Modifier
      </Button>
      <Dialog open={open} title="Modifier le campus" onClose={() => setOpen(false)}>
        <Form method="post" className="flex flex-col gap-3" onSubmit={() => setOpen(false)}>
          <input type="hidden" name="intent" value="updateCampus" />
          <input type="hidden" name="id" value={campus.id} />
          <CampusFields campus={campus} managers={managers} />
          <Button type="submit" icon="check">
            Enregistrer
          </Button>
        </Form>
      </Dialog>
    </>
  );
}
