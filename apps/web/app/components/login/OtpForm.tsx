import { useEffect, useState } from 'react';
import { Form } from 'react-router';
import { Button, Field, Input } from '~/components/ui';
import { useManualCodes } from '~/lib/manual-codes';

/** Attente avant de pouvoir redemander un code (limite appliquée par l'API). */
const WAIT_SECONDS = 60;

/** Saisie du code à 6 chiffres ; un nouveau code peut être demandé après une minute. */
export function OtpForm({
  phone,
  sentAt,
  busy,
}: {
  phone: string;
  /** Instant du dernier envoi ; 0 quand la réponse affichée n'est pas un envoi (code refusé…). */
  sentAt: number;
  busy: boolean;
}) {
  const manualCodes = useManualCodes();
  const [wait, setWait] = useState(WAIT_SECONDS);
  useEffect(() => {
    if (sentAt) setWait(WAIT_SECONDS);
  }, [sentAt]);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return (
    <div className="flex flex-col gap-3">
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intent" value="verify" />
        <input type="hidden" name="phone" value={phone} />
        <Field
          label="Code à 6 chiffres"
          hint={manualCodes ? 'Pas de code ? Demandez-le à la direction.' : undefined}
        >
          <Input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="\d{6}"
            required
            className="tnum !min-h-13 text-center font-heading text-[28px] tracking-[.3em]"
          />
        </Field>
        <Button type="submit" disabled={busy} className="!min-h-13 text-[19px]">
          Valider
        </Button>
      </Form>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
        {!manualCodes && (
          <Form method="post">
            <input type="hidden" name="intent" value="resend" />
            <input type="hidden" name="phone" value={phone} />
            {wait > 0 ? (
              <span className="text-neutral-700">
                Pas de code ? Nouvel envoi possible dans <span className="tnum">{wait}</span> s.
              </span>
            ) : (
              <Button type="submit" variant="ghost" icon="refresh-cw" disabled={busy}>
                Renvoyer le code
              </Button>
            )}
          </Form>
        )}
        <a href="">Changer de numéro</a>
      </div>
    </div>
  );
}
