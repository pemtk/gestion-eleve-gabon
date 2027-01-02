import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import type { StaffMember } from '@sge/shared';
import { Button, FilePicker, Section } from '~/components/ui';
import { StaffPhoto } from './StaffPhoto';

/** Photo de la personne : la choisir, la remplacer ou la retirer. */
export function PhotoSection({ member }: { member: StaffMember }) {
  const busy = useNavigation().state !== 'idle';
  const [picked, setPicked] = useState(false);
  return (
    <Section title="Photo">
      <div className="flex flex-wrap items-center gap-5">
        <StaffPhoto person={member} size={84} />
        <Form
          method="post"
          encType="multipart/form-data"
          className="flex min-w-[240px] flex-1 flex-col gap-3"
        >
          <input type="hidden" name="intent" value="photo" />
          <FilePicker
            name="photo"
            kind="staff-photo"
            label={member.photoFileId ? 'Remplacer la photo' : 'Ajouter une photo'}
            onPick={(file) => setPicked(!!file)}
          />
          {picked && (
            <Button type="submit" icon="check" disabled={busy} className="self-start">
              Enregistrer la photo
            </Button>
          )}
        </Form>
        {member.photoFileId && (
          <Form method="post">
            <input type="hidden" name="intent" value="removePhoto" />
            <Button type="submit" variant="ghost" disabled={busy}>
              Retirer la photo
            </Button>
          </Form>
        )}
      </div>
    </Section>
  );
}
