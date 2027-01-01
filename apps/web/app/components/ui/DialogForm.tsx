import { useEffect, useRef, useState } from 'react';
import { Form, useActionData, useNavigation } from 'react-router';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Notice } from './Notice';

type Result = { ok: boolean; error?: string } | undefined;

/**
 * Bouton qui ouvre un formulaire (ou une demande de confirmation) dans une boîte de dialogue.
 * La boîte se ferme quand l'action a réussi ; en cas d'erreur la saisie est conservée.
 */
export function DialogForm({
  label,
  icon,
  variant = 'secondary',
  ariaLabel,
  className,
  title,
  submit,
  fields,
  children,
}: {
  label: React.ReactNode;
  icon?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  ariaLabel?: string;
  className?: string;
  title: string;
  /** Texte du bouton d'envoi. */
  submit: string;
  /** Champs cachés (intention, identifiant…). */
  fields: Record<string, string>;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const submitted = useRef(false);
  const navigation = useNavigation();
  const result = useActionData() as Result;

  useEffect(() => {
    if (!submitted.current || navigation.state !== 'idle') return;
    submitted.current = false;
    setFailed(!result?.ok);
    if (result?.ok) setOpen(false);
  }, [navigation.state, result]);

  return (
    <>
      <Button
        variant={variant}
        icon={icon}
        aria-label={ariaLabel}
        className={className}
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <Dialog open={open} title={title} onClose={() => setOpen(false)}>
        {open && (
          <Form
            method="post"
            preventScrollReset
            onSubmit={() => {
              submitted.current = true;
            }}
            className="flex flex-col gap-3 text-left"
          >
            {Object.entries(fields).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            {children}
            {failed && result?.error && <Notice tone="error">{result.error}</Notice>}
            <div className="mt-1 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={navigation.state !== 'idle'}>
                {submit}
              </Button>
            </div>
          </Form>
        )}
      </Dialog>
    </>
  );
}
