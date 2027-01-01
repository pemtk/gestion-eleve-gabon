import { useState } from 'react';
import { Form } from 'react-router';
import type { Campus } from '@sge/shared';
import { Button, Dialog, Field, Input } from '~/components/ui';

/** Champs d'un campus, communs à l'ajout et à la modification. */
export function CampusFields({ campus }: { campus?: Campus }) {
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
    </>
  );
}

/** Bouton « Modifier » d'un campus et sa boîte de dialogue. */
export function CampusEditButton({ campus }: { campus: Campus }) {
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
          <CampusFields campus={campus} />
          <Button type="submit" icon="check">
            Enregistrer
          </Button>
        </Form>
      </Dialog>
    </>
  );
}
