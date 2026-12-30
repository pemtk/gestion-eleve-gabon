import { useState } from 'react';
import { Form } from 'react-router';
import type { StaffMember } from '@sge/shared';
import { Button, Dialog, Field, Input, Notice } from '~/components/ui';
import { dateLabel } from '~/lib/date';

/** Départ d'une personne (son dossier est archivé, jamais supprimé) ou retour en activité. */
export function DepartureSection({
  member,
  today,
  allowed,
}: {
  member: StaffMember;
  today: string;
  /** Droit d'enregistrer un départ ou un retour. */
  allowed: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (member.archivedAt)
    return (
      <Notice tone="info">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex-1">
            Dossier archivé : départ le {dateLabel(member.leftOn)}. Il se consulte mais ne se
            modifie plus.
          </span>
          {allowed && (
            <Form method="post">
              <input type="hidden" name="intent" value="reactivate" />
              <Button type="submit" variant="secondary">
                Réactiver le dossier
              </Button>
            </Form>
          )}
        </div>
      </Notice>
    );
  return (
    <div>
      <Button variant="secondary" icon="log-out" onClick={() => setOpen(true)}>
        Enregistrer un départ
      </Button>
      <Dialog open={open} title="Enregistrer un départ" onClose={() => setOpen(false)}>
        <p className="text-[14px] text-neutral-700">
          Le dossier sera archivé avec ses contrats et ses documents. Vous pourrez le réactiver.
        </p>
        <Form method="post" className="flex flex-col gap-3" onSubmit={() => setOpen(false)}>
          <input type="hidden" name="intent" value="archive" />
          <Field label="Date de départ">
            <Input type="date" name="leftOn" defaultValue={today} required />
          </Field>
          <Field label="Motif">
            <Input name="reason" placeholder="Ex. Démission, retraite" required maxLength={300} />
          </Field>
          <Button type="submit">Archiver le dossier</Button>
        </Form>
      </Dialog>
    </div>
  );
}
