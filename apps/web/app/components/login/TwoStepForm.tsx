import { useState } from 'react';
import { Form, Link } from 'react-router';
import { Button, Field, Input } from '~/components/ui';
import { CodeInput } from './CodeInput';

const LINK = 'w-fit text-[13px] text-accent-700 underline underline-offset-4 hover:text-accent-800';

/** Seconde étape : code de l'application d'authentification, ou code de secours si le téléphone est perdu. */
export function TwoStepForm({ challenge, busy }: { challenge: string; busy: boolean }) {
  const [recovery, setRecovery] = useState(false);
  return (
    <Form method="post" className="flex flex-col gap-4">
      <input type="hidden" name="intent" value="two-step" />
      <input type="hidden" name="challenge" value={challenge} />
      {recovery ? (
        <Field
          key="recovery"
          label="Code de secours"
          hint="Chaque code sert une seule fois. Aucun code ? La direction de l’école ou l’administrateur peut débloquer votre compte."
        >
          <Input
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="ABCDE-FGH23"
            maxLength={12}
            required
            autoFocus
            className="tnum !min-h-13 text-center text-[20px] tracking-[.12em] uppercase"
          />
        </Field>
      ) : (
        <Field key="app" label="Code à 6 chiffres">
          <CodeInput autoFocus />
        </Field>
      )}
      <button type="button" className={LINK} onClick={() => setRecovery(!recovery)}>
        {recovery ? 'Utiliser mon application' : 'Téléphone perdu ? Utiliser un code de secours'}
      </button>
      <Button type="submit" disabled={busy} className="!min-h-13 text-[19px]">
        Valider
      </Button>
      <Link to="" reloadDocument className={LINK}>
        Revenir à la connexion
      </Link>
    </Form>
  );
}
