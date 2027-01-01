import { useState } from 'react';
import { Form } from 'react-router';
import { Button, Dialog, Field, Input } from '~/components/ui';

/** Action qui exige un motif : un bouton, puis une fenêtre de confirmation. */
export function ReasonButton({
  label,
  title,
  intent,
  id,
  hint,
  variant = 'ghost',
}: {
  label: string;
  title: string;
  intent: string;
  id?: string;
  hint?: string;
  variant?: 'ghost' | 'secondary';
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} aria-label={title} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} title={title} onClose={() => setOpen(false)}>
        {open && (
          <Form
            method="post"
            className="flex flex-col gap-3"
            onSubmit={() => setTimeout(() => setOpen(false), 0)}
          >
            <input type="hidden" name="intent" value={intent} />
            <input type="hidden" name="id" value={id ?? ''} />
            {hint && <p className="text-[14px]">{hint}</p>}
            <Field label="Motif">
              <Input name="reason" required maxLength={300} />
            </Field>
            <Button type="submit">Confirmer</Button>
          </Form>
        )}
      </Dialog>
    </>
  );
}
