import { QRCodeSVG } from 'qrcode.react';
import { useFetcher } from 'react-router';
import type { TwoStepSetup } from '@sge/shared';
import { CodeInput } from '~/components/login/CodeInput';
import { Button, Field, Input, Notice, Section } from '~/components/ui';
import type { SecurityResult } from '~/lib/two-step';

const grouped = (secret: string) => secret.match(/.{1,4}/g)?.join(' ') ?? secret;

/** Clé à enregistrer dans l'application, puis premier code qui prouve qu'elle l'est. */
function ConfirmStep({ setup }: { setup: TwoStepSetup }) {
  const confirm = useFetcher<SecurityResult>({ key: 'two-step-codes' });
  return (
    <div className="flex flex-col gap-5">
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[14px] text-neutral-700">
        <li>
          Installez une application d’authentification sur votre téléphone, par exemple Google
          Authenticator ou Microsoft Authenticator.
        </li>
        <li>Dans l’application, ajoutez un compte et scannez ce code.</li>
        <li>Saisissez les 6 chiffres affichés par l’application.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-5">
        <div className="rounded-md bg-white p-3" role="img" aria-label="QR code à scanner">
          <QRCodeSVG value={setup.uri} size={168} />
        </div>
        <div className="min-w-[200px] flex-1 text-[13px] text-neutral-700">
          Vous ne pouvez pas scanner ? Saisissez cette clé :
          <div className="tnum mt-1.5 text-[15px] break-words text-text">
            {grouped(setup.secret)}
          </div>
        </div>
      </div>
      <confirm.Form method="post" className="flex max-w-xs flex-col gap-3">
        <input type="hidden" name="intent" value="confirm" />
        <Field label="Code à 6 chiffres">
          <CodeInput />
        </Field>
        {confirm.data && 'error' in confirm.data && (
          <Notice tone="error">{confirm.data.error}</Notice>
        )}
        <Button type="submit" disabled={confirm.state !== 'idle'}>
          Activer
        </Button>
      </confirm.Form>
    </div>
  );
}

/** Activation de la connexion en deux étapes : mot de passe, puis enregistrement de l'application. */
export function SetupPanel({ hasPassword }: { hasPassword: boolean }) {
  const start = useFetcher<SecurityResult>();
  const setup = start.data && 'setup' in start.data ? start.data.setup : null;
  return (
    <Section title="Connexion en deux étapes">
      {setup ? (
        <ConfirmStep setup={setup} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-[14px] text-neutral-700">
            À chaque connexion, Scovia vous demandera aussi un code affiché par une application sur
            votre téléphone. Quelqu’un qui connaît votre mot de passe ne pourra pas entrer.
            L’application fonctionne sans réseau.
          </p>
          <start.Form method="post" className="flex max-w-xs flex-col gap-3">
            <input type="hidden" name="intent" value="setup" />
            {hasPassword && (
              <Field label="Votre mot de passe actuel">
                <Input name="password" type="password" autoComplete="current-password" required />
              </Field>
            )}
            {start.data && 'error' in start.data && (
              <Notice tone="error">{start.data.error}</Notice>
            )}
            <Button type="submit" icon="shield-check" disabled={start.state !== 'idle'}>
              Commencer
            </Button>
          </start.Form>
        </div>
      )}
    </Section>
  );
}
