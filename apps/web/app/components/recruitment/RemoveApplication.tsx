import { useState } from 'react';
import { Form } from 'react-router';
import { Button, Dialog } from '~/components/ui';

/** Effacement définitif d'une candidature, après confirmation. */
export function RemoveApplication({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" className="self-end" onClick={() => setOpen(true)}>
        Effacer cette candidature
      </Button>
      <Dialog open={open} title="Effacer la candidature ?" onClose={() => setOpen(false)}>
        <p className="text-[14px]">
          La candidature de {name}, ses entretiens et ses pièces seront effacés définitivement.
        </p>
        <Form method="post" className="flex justify-end gap-2">
          <input type="hidden" name="intent" value="remove" />
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Garder
          </Button>
          <Button type="submit">Effacer</Button>
        </Form>
      </Dialog>
    </>
  );
}
