import { Form, useNavigation } from 'react-router';
import type { SchoolAccessRow, StaffStructure, TwoStepAccount } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { AccessCard } from '~/components/access/AccessCard';
import { ProtectedAccounts } from '~/components/two-step/ProtectedAccounts';
import { AccessFields } from '~/components/access/AccessFields';
import { ActionNotice, Button, Field, Input, Section } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { invited } from '~/lib/manual-codes.server';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/access';

/** Accès à l'espace établissement : qui peut entrer, et ce que chacun peut voir ou faire. Réservé à la direction. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const [rows, structure, protectedAccounts] = await Promise.all([
    api.get<SchoolAccessRow[]>('/school/accesses'),
    api.get<StaffStructure>('/school/staff-structure'),
    api.get<TwoStepAccount[]>('/two-step-accounts'),
  ]);
  return { rows, campuses: structure.campuses, protectedAccounts };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const path = `/school/accesses/${encodeURIComponent(str(fd, 'id'))}`;
  const rights = {
    profile: str(fd, 'profile'),
    permissions: fd.getAll('permissions').map(String),
    campusId: str(fd, 'campusId') || null,
  };
  switch (str(fd, 'intent')) {
    case 'invite':
      return run(
        () =>
          api.post<{ smsSent: boolean }>('/school/accesses', {
            ...rights,
            name: str(fd, 'name'),
            phone: str(fd, 'phone'),
          }),
        (r) =>
          invited(
            'Accès créé.',
            r.smsSent
              ? 'La personne l’active avec un code reçu par SMS.'
              : 'Le SMS n’est pas parti : renvoyez l’invitation dans quelques minutes.',
          ),
      );
    case 'update':
      return run(() => api.put(path, rights), 'Droits enregistrés : ils s’appliquent déjà.');
    case 'revoke':
      return run(() => api.post(`${path}/revoke`), 'Accès retiré et sessions fermées.');
    case 'restore':
      return run(() => api.post(`${path}/restore`), 'Accès rétabli.');
    case 'two-step-reset':
      return run(
        () => api.post(`/two-step-accounts/${encodeURIComponent(str(fd, 'id'))}/reset`),
        'Deuxième étape retirée.',
      );
    case 'resend':
      return run(() => api.post(`${path}/resend`), 'Invitation renvoyée.');
  }
  return null;
}

export default function Access({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const busy = useNavigation().state !== 'idle';
  return (
    <>
      <PageHeader kicker={`Accès · ${school}`} title="Qui peut voir quoi" />
      <ActionNotice result={actionData ?? undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {d.rows.map((row) => (
            <AccessCard key={row.id} row={row} campuses={d.campuses} />
          ))}
          <ProtectedAccounts accounts={d.protectedAccounts} />
        </div>
        <Section title="Nouvel accès">
          <Form method="post" key={d.rows.length} className="flex flex-col gap-3.5">
            <input type="hidden" name="intent" value="invite" />
            <Field label="Prénom et nom">
              <Input name="name" required />
            </Field>
            <Field
              label="Téléphone"
              hint="Un numéro déjà utilisé par un autre compte n’est pas accepté."
            >
              <Input name="phone" inputMode="tel" placeholder="Ex. +236 70 12 34 56" required />
            </Field>
            <AccessFields campuses={d.campuses} />
            <Button type="submit" icon="send" disabled={busy}>
              Créer l’accès
            </Button>
          </Form>
        </Section>
      </div>
    </>
  );
}
