import type { TwoStepAccount } from '@sge/shared';
import { InviteForm, type InviteOrganization } from '~/components/admin/InviteForm';
import { Cell, DataGrid, PageHeader } from '~/components/blocks';
import { ProtectedAccounts } from '~/components/two-step/ProtectedAccounts';
import { ActionNotice, DialogForm } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { flag, str } from '~/lib/form';
import { invited } from '~/lib/manual-codes.server';
import type { Route } from './+types/users';

type InstitutionalUser = {
  id: number;
  name: string;
  role: string;
  scope: string;
  status: string;
  disabled: boolean;
  hasAccount: boolean;
};

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'admin');
  const [users, orgs, protectedAccounts] = await Promise.all([
    api.get<InstitutionalUser[]>('/admin/users'),
    api.get<InviteOrganization[]>('/admin/organizations'),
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
  if (str(fd, 'intent') === 'disabled') {
    const disabled = flag(fd, 'disabled');
    return run(
      () => api.put(`/admin/users/${str(fd, 'id')}/disabled`, { disabled }),
      disabled ? 'Compte désactivé.' : 'Compte réactivé.',
    );
  }
  if (str(fd, 'intent') === 'two-step-reset')
    return run(
      () => api.post(`/two-step-accounts/${encodeURIComponent(str(fd, 'id'))}/reset`),
      'Deuxième étape retirée.',
    );
  const role = str(fd, 'role') === 'Agent' ? 'agent' : 'partenaire';
  return run(
    () =>
      api.post<{ smsSent: boolean }>('/admin/users/invite', {
        name: str(fd, 'name'),
        phone: str(fd, 'phone'),
        role,
        countries: fd.getAll('country').map(String),
        scopes: fd.getAll('scope').map(String),
        networks: fd.getAll('network').map(String),
      }),
    (r) =>
      invited(
        'Compte créé.',
        r.smsSent
          ? 'Invitation envoyée par SMS.'
          : 'Le SMS n’est pas parti : la personne peut activer son compte depuis la page de connexion, avec « Code SMS » et son numéro.',
      ),
  );
}

/** Agents et partenaires : invitation, périmètre, désactivation d'un compte. */
export default function AdminUsers({ loaderData: d, actionData }: Route.ComponentProps) {
  return (
    <>
      <PageHeader kicker="Utilisateurs institutionnels" title="Agents et partenaires" />
      <ActionNotice result={actionData ?? undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <InviteForm key={d.users.length} schools={d.schools} networks={d.networks} />
        <div className="flex min-w-0 flex-col gap-5">
          <DataGrid
            title="Utilisateurs"
            note={`${d.users.length} comptes`}
            columns="1.5fr .8fr 1.4fr .9fr .9fr"
            head={['Nom', 'Profil', 'Périmètre', 'Statut', '']}
            rows={d.users.map((u) => [
              u.name,
              u.role,
              u.scope,
              <Cell key="s">{u.status}</Cell>,
              u.hasAccount && <AccountSwitch key="d" user={u} />,
            ])}
          />
          <ProtectedAccounts accounts={d.protectedAccounts} />
        </div>
      </div>
    </>
  );
}

/** Désactiver un compte (la personne ne peut plus se connecter) ou le réactiver. */
function AccountSwitch({ user }: { user: InstitutionalUser }) {
  return (
    <DialogForm
      variant="ghost"
      label={user.disabled ? 'Réactiver' : 'Désactiver'}
      title={`${user.disabled ? 'Réactiver' : 'Désactiver'} le compte de ${user.name} ?`}
      submit={user.disabled ? 'Réactiver' : 'Désactiver'}
      fields={{ intent: 'disabled', id: String(user.id), disabled: String(!user.disabled) }}
    >
      <p className="text-[13.5px] text-neutral-700">
        {user.disabled
          ? 'La personne pourra de nouveau se connecter avec son numéro et son mot de passe.'
          : 'La personne est déconnectée et ne peut plus se connecter. Ses comptes-rendus sont conservés.'}
      </p>
    </DialogForm>
  );
}
