import { useState } from 'react';
import { Form } from 'react-router';
import {
  ALL_REGIONS,
  COUNTRIES,
  countryByCode,
  type CountryCode,
  type TwoStepAccount,
} from '@sge/shared';
import { Cell, DataGrid, PageHeader } from '~/components/blocks';
import { ProtectedAccounts } from '~/components/two-step/ProtectedAccounts';
import { ActionNotice, Button, Chips, Field, Input, Section } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { invited } from '~/lib/manual-codes.server';
import type { Route } from './+types/users';

type U = { name: string; role: string; scope: string; status: string };
type Org = { id: string; name: string; type: string; country: string };

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'admin');
  const [users, orgs, protectedAccounts] = await Promise.all([
    api.get<U[]>('/admin/users'),
    api.get<Org[]>('/admin/organizations'),
    api.get<TwoStepAccount[]>('/two-step-accounts'),
  ]);
  return {
    users,
    protectedAccounts,
    schools: orgs.filter((o) => o.type === 'École'),
    networks: orgs.filter((o) => o.type !== 'École'),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'admin');
  const fd = await request.formData();
  if (str(fd, 'intent') === 'two-step-reset')
    return run(
      () => api.post(`/two-step-accounts/${encodeURIComponent(str(fd, 'id'))}/reset`),
      'Deuxième étape retirée.',
    );
  const role = str(fd, 'role') === 'Agent' ? 'agent' : 'partenaire';
  return run(
    () =>
      api.post('/admin/users/invite', {
        name: str(fd, 'name'),
        phone: str(fd, 'phone'),
        role,
        countries: fd.getAll('country').map(String),
        scopes: fd.getAll('scope').map(String),
        networks: fd.getAll('network').map(String),
      }),
    invited('Compte créé.', 'Invitation envoyée par SMS.'),
  );
}

export default function AdminUsers({ loaderData: d, actionData }: Route.ComponentProps) {
  const [role, setRole] = useState('Agent');
  const [countries, setCountries] = useState<CountryCode[]>(['GA']);
  const [scopes, setScopes] = useState<string[]>([]);
  const [networks, setNetworks] = useState<string[]>([]);
  const options =
    role === 'Agent'
      ? d.schools.filter((s) => countries.includes(s.country as CountryCode)).map((s) => s.name)
      : [ALL_REGIONS, ...countries.flatMap((c) => countryByCode(c).regions as readonly string[])];
  const networkOptions = d.networks
    .filter((n) => countries.includes(n.country as CountryCode))
    .map((n) => n.name);
  const toggle = (s: string) =>
    setScopes((x) => {
      // « Toutes les provinces » est exclusif : le choisir efface les régions, et vice versa.
      if (s === ALL_REGIONS) return x.includes(s) ? [] : [s];
      const next = x.filter((v) => v !== ALL_REGIONS);
      return next.includes(s) ? next.filter((v) => v !== s) : [...next, s];
    });
  const toggleNetwork = (name: string) =>
    setNetworks((x) => (x.includes(name) ? x.filter((v) => v !== name) : [...x, name]));
  const toggleCountry = (label: string) => {
    const c = COUNTRIES.find((x) => label.endsWith(x.name));
    if (!c) return;
    setCountries((x) => (x.includes(c.code) ? x.filter((v) => v !== c.code) : [...x, c.code]));
    setScopes([]);
    setNetworks([]);
  };
  return (
    <>
      <PageHeader kicker="Utilisateurs institutionnels" title="Agents et partenaires" />
      <ActionNotice result={actionData ?? undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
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
              label={
                role === 'Agent' ? 'Écoles assignées' : 'Régions autorisées (données agrégées)'
              }
            >
              <Chips name="scope-ui" multiple options={options} value={scopes} onChange={toggle} />
            </Field>
            {scopes.map((s) => (
              <input key={s} type="hidden" name="scope" value={s} />
            ))}
            {networks.map((name) => (
              <input
                key={name}
                type="hidden"
                name="network"
                value={d.networks.find((n) => n.name === name)?.id ?? name}
              />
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
        <div className="flex min-w-0 flex-col gap-5">
          <DataGrid
            title="Utilisateurs"
            note={`${d.users.length} comptes`}
            columns="1.8fr .9fr 1.5fr 1fr"
            head={['Nom', 'Profil', 'Périmètre', 'Statut']}
            rows={d.users.map((u) => [u.name, u.role, u.scope, <Cell key="s">{u.status}</Cell>])}
          />
          <ProtectedAccounts accounts={d.protectedAccounts} />
        </div>
      </div>
    </>
  );
}
