import { useState } from 'react';
import { Form } from 'react-router';
import {
  COUNTRIES,
  countryByCode,
  LAUNCH_COUNTRY,
  SCHOOL_LEVELS,
  type CountryCode,
  type Organization,
} from '@sge/shared';
import { Cell, DataGrid, PageHeader } from '~/components/blocks';
import { ActionNotice, Button, Chips, Field, Input, Section, Select } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useManualCodes } from '~/lib/manual-codes';
import { invited } from '~/lib/manual-codes.server';
import type { Route } from './+types/organizations';

export async function loader({ request }: Route.LoaderArgs) {
  return {
    orgs: await (await spaceApi(request, 'admin')).get<Organization[]>('/admin/organizations'),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'admin');
  const fd = await request.formData();
  const type = str(fd, 'type');
  const director =
    type === 'École' && str(fd, 'directorName')
      ? { name: str(fd, 'directorName'), phone: str(fd, 'directorPhone') }
      : undefined;
  return run(
    () =>
      api.post<{ status: string; smsSent: boolean }>('/admin/organizations', {
        type,
        name: str(fd, 'name'),
        address: str(fd, 'address'),
        phone: str(fd, 'phone'),
        email: str(fd, 'email'),
        parentId: str(fd, 'parentId') || undefined,
        country: str(fd, 'country') || LAUNCH_COUNTRY,
        province: type === 'École' ? str(fd, 'province') || undefined : undefined,
        level: type === 'École' ? str(fd, 'level') || undefined : undefined,
        director,
      }),
    ({ status, smsSent }) => {
      const done = status.startsWith('Essai')
        ? 'Organisation créée avec 30 jours d’essai.'
        : 'Organisation créée.';
      return director
        ? invited(
            done,
            smsSent
              ? 'La direction reçoit un SMS pour activer son compte.'
              : 'Le SMS n’est pas parti : la direction peut activer son compte depuis la page de connexion, avec « Code SMS » et son numéro.',
          )
        : done;
    },
  );
}

export default function Organizations({ loaderData: d, actionData }: Route.ComponentProps) {
  const manualCodes = useManualCodes();
  const [type, setType] = useState('École');
  const [country, setCountry] = useState<CountryCode>(LAUNCH_COUNTRY);
  const parents = d.orgs.filter((o) => o.type !== 'École');
  const regions = countryByCode(country).regions;
  return (
    <>
      <PageHeader kicker="Organisations" title="Créer une organisation" />
      <ActionNotice result={actionData ?? undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Section title="Nouvelle organisation">
          <Form method="post" className="flex flex-col gap-3.5">
            <input type="hidden" name="type" value={type} />
            <Field label="Type">
              <Chips
                name="type-ui"
                options={['École', 'Diocèse', 'Réseau']}
                value={type}
                onChange={setType}
              />
            </Field>
            <Field label="Nom">
              <Input name="name" required />
            </Field>
            <Field label="Adresse">
              <Input name="address" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Téléphone">
                <Input name="phone" inputMode="tel" />
              </Field>
              <Field label="Email">
                <Input name="email" type="email" />
              </Field>
            </div>
            {type === 'École' && (
              <Field label="Rattachée à" hint="Facultatif : un diocèse ou un réseau existant">
                <Select name="parentId">
                  <option value="">Aucune</option>
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Pays" hint="Détermine l’indicatif téléphonique et les régions">
              <Select
                name="country"
                value={country}
                onChange={(e) => setCountry(e.target.value as CountryCode)}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name} (+{c.dialCode})
                  </option>
                ))}
              </Select>
            </Field>
            {type === 'École' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Région" hint="Sert aux indicateurs par région">
                  <Select name="province">
                    <option value="">Non renseignée</option>
                    {regions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Niveau">
                  <Select name="level">
                    <option value="">Non renseigné</option>
                    {SCHOOL_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
            {type === 'École' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Direction — nom"
                  hint={
                    manualCodes ? 'Son code se remet en main propre' : 'Reçoit un SMS d’invitation'
                  }
                >
                  <Input name="directorName" />
                </Field>
                <Field label="Direction — téléphone">
                  <Input
                    name="directorPhone"
                    inputMode="tel"
                    placeholder={`+${countryByCode(country).dialCode} …`}
                  />
                </Field>
              </div>
            )}
            <Button type="submit" icon="plus">
              Enregistrer
            </Button>
          </Form>
        </Section>
        <DataGrid
          title="Arborescence"
          note={`${d.orgs.length} organisations`}
          columns="1.8fr .8fr .9fr 1fr 1fr"
          head={['Organisation', 'Type', 'Pays', 'Formule', 'Statut']}
          rows={d.orgs.map((o) => [
            <span key="n" style={{ paddingLeft: o.parentId ? 14 : 0 }}>
              {o.parentId && '↳ '}
              {o.name}
            </span>,
            o.type,
            o.country ? countryByCode(o.country).name : '—',
            o.plan,
            <Cell key="s">{o.status}</Cell>,
          ])}
        />
      </div>
    </>
  );
}
