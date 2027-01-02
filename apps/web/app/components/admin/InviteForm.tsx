import { useState } from 'react';
import { Form } from 'react-router';
import {
  ALL_REGIONS,
  COUNTRIES,
  countryByCode,
  LAUNCH_COUNTRY,
  type CountryCode,
} from '@sge/shared';
import { Button, Chips, Field, Input, Section } from '~/components/ui';

export type InviteOrganization = { id: string; name: string; type: string; country: string };

/** Invitation d'un agent (écoles assignées) ou d'un partenaire (régions et réseaux autorisés). */
export function InviteForm({
  schools,
  networks: networkList,
}: {
  schools: InviteOrganization[];
  networks: InviteOrganization[];
}) {
  const [role, setRole] = useState('Agent');
  const [countries, setCountries] = useState<CountryCode[]>([LAUNCH_COUNTRY]);
  const [scopes, setScopes] = useState<string[]>([]);
  const [networks, setNetworks] = useState<string[]>([]);
  const choice = ({ id, name }: InviteOrganization) => ({ value: id, label: name });
  const options =
    role === 'Agent'
      ? schools.filter((s) => countries.includes(s.country as CountryCode)).map(choice)
      : [ALL_REGIONS, ...countries.flatMap((c) => countryByCode(c).regions as readonly string[])];
  const networkOptions = networkList
    .filter((n) => countries.includes(n.country as CountryCode))
    .map(choice);
  const toggle = (s: string) =>
    setScopes((x) => {
      // « Toutes les provinces » est exclusif : le choisir efface les régions, et vice versa.
      if (s === ALL_REGIONS) return x.includes(s) ? [] : [s];
      const next = x.filter((v) => v !== ALL_REGIONS);
      return next.includes(s) ? next.filter((v) => v !== s) : [...next, s];
    });
  const toggleNetwork = (id: string) =>
    setNetworks((x) => (x.includes(id) ? x.filter((v) => v !== id) : [...x, id]));
  const toggleCountry = (label: string) => {
    const c = COUNTRIES.find((x) => label.endsWith(x.name));
    if (!c) return;
    setCountries((x) => (x.includes(c.code) ? x.filter((v) => v !== c.code) : [...x, c.code]));
    setScopes([]);
    setNetworks([]);
  };
  return (
    <Section title="Inviter">
      <Form method="post" className="flex flex-col gap-3.5">
        <input type="hidden" name="role" value={role} />
        {countries.map((c) => (
          <input key={c} type="hidden" name="country" value={c} />
        ))}
        <Field label="Profil">
          <Chips
            name="role-ui"
            options={['Agent', 'Partenaire']}
            value={role}
            onChange={(r) => {
              setRole(r);
              setScopes([]);
              setNetworks([]);
            }}
          />
        </Field>
        <Field label="Pays du périmètre">
          <Chips
            name="country-ui"
            multiple
            options={COUNTRIES.map((c) => `${c.flag} ${c.name}`)}
            value={countries.map((c) => `${countryByCode(c).flag} ${countryByCode(c).name}`)}
            onChange={toggleCountry}
          />
        </Field>
        <Field label="Nom">
          <Input name="name" required />
        </Field>
        <Field label="Téléphone">
          <Input name="phone" inputMode="tel" placeholder="Ex. +236 70 12 34 56" required />
        </Field>
        {role === 'Partenaire' && (
          <Field label="Réseaux autorisés (leurs écoles uniquement)">
            <Chips
              name="network-ui"
              multiple
              options={networkOptions}
              value={networks}
              onChange={toggleNetwork}
            />
          </Field>
        )}
        <Field
          label={role === 'Agent' ? 'Écoles assignées' : 'Régions autorisées (données agrégées)'}
        >
          <Chips name="scope-ui" multiple options={options} value={scopes} onChange={toggle} />
        </Field>
        {scopes.map((s) => (
          <input key={s} type="hidden" name="scope" value={s} />
        ))}
        {networks.map((id) => (
          <input key={id} type="hidden" name="network" value={id} />
        ))}
        <Button
          type="submit"
          icon="send"
          disabled={
            !countries.length ||
            (role === 'Agent' ? !scopes.length : !scopes.length && !networks.length)
          }
        >
          Inviter
        </Button>
      </Form>
    </Section>
  );
}
