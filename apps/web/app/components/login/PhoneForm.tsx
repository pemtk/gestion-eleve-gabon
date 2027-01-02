import { useState } from 'react';
import { Form } from 'react-router';
import { COUNTRIES, countryByCode, LAUNCH_COUNTRY } from '@sge/shared';
import { Button, Chips, Field, Input } from '~/components/ui';
import { useManualCodes } from '~/lib/manual-codes';

/** Première étape de la connexion : numéro de téléphone, puis mot de passe ou code. */
export function PhoneForm({ busy }: { busy: boolean }) {
  // Serveur sans SMS : le code vient de la direction ou de l'administrateur, en main propre.
  const manualCodes = useManualCodes();
  const MODES = ['Mot de passe', manualCodes ? 'Code' : 'Code SMS'];
  const [mode, setMode] = useState(MODES[0]!);
  const [dial, setDial] = useState<string>(countryByCode(LAUNCH_COUNTRY).dialCode);
  const country = COUNTRIES.find((c) => c.dialCode === dial) ?? COUNTRIES[0];
  return (
    <Form method="post" className="flex flex-col gap-4">
      <Field label="Numéro de téléphone">
        <div className="flex gap-2">
          <select
            name="dial"
            aria-label="Pays"
            value={dial}
            onChange={(e) => setDial(e.target.value)}
            className="tnum min-h-12 rounded-md border border-divider bg-transparent px-2.5 text-[15px]"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.dialCode}>
                {c.flag} +{c.dialCode}
              </option>
            ))}
          </select>
          <Input
            name="phone"
            inputMode="tel"
            autoComplete="username"
            placeholder={country.example}
            required
            className="tnum !min-h-12 flex-1 text-[16px]"
          />
        </div>
      </Field>
      <Chips name="mode-ui" options={MODES} value={mode} onChange={setMode} />
      <input type="hidden" name="mode" value={mode === MODES[1] ? 'otp' : 'password'} />
      {mode === MODES[0] ? (
        <Field label="Mot de passe">
          <Input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="!min-h-12"
          />
          <button
            type="button"
            onClick={() => setMode(MODES[1]!)}
            className="mt-1 w-fit text-[13px] text-accent-700 underline underline-offset-4 hover:text-accent-800"
          >
            {manualCodes
              ? 'Mot de passe oublié ou premier accès ? Utiliser un code'
              : 'Mot de passe oublié ou premier accès ? Recevoir un code par SMS'}
          </button>
        </Field>
      ) : (
        <p className="text-[14px] text-neutral-700">
          {manualCodes
            ? 'Saisissez ensuite le code à 6 chiffres remis par votre établissement.'
            : 'Nous vous envoyons un code à 6 chiffres par SMS. Pas besoin de mot de passe.'}
        </p>
      )}
      <Button type="submit" disabled={busy} icon="arrow-right" className="!min-h-13 text-[19px]">
        {mode === MODES[0] ? 'Connexion' : manualCodes ? 'Continuer' : 'Recevoir le code'}
      </Button>
    </Form>
  );
}
