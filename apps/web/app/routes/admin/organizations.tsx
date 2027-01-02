import { countryByCode, LAUNCH_COUNTRY, type Organization } from '@sge/shared';
import { OrganizationEdit } from '~/components/admin/OrganizationEdit';
import { OrganizationForm } from '~/components/admin/OrganizationForm';
import { Cell, DataGrid, PageHeader } from '~/components/blocks';
import { ActionNotice } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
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
  if (str(fd, 'intent') === 'update')
    return run(
      () =>
        api.patch(`/admin/organizations/${str(fd, 'id')}`, {
          name: str(fd, 'name'),
          country: str(fd, 'country'),
          province: str(fd, 'province') || undefined,
          level: str(fd, 'level') || undefined,
          parentId: str(fd, 'parentId') || null,
        }),
      'Organisation modifiée.',
    );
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

/** Écoles, diocèses et réseaux : création, rattachement, modification. */
export default function Organizations({ loaderData: d, actionData }: Route.ComponentProps) {
  const networks = d.orgs.filter((o) => o.type !== 'École');
  return (
    <>
      <PageHeader kicker="Organisations" title="Écoles et réseaux" />
      <ActionNotice result={actionData ?? undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <OrganizationForm key={d.orgs.length} networks={networks} />
        <DataGrid
          title="Arborescence"
          note={`${d.orgs.length} organisations`}
          columns="1.8fr .8fr .9fr .9fr 1fr .4fr"
          head={['Organisation', 'Type', 'Pays', 'Formule', 'Statut', '']}
          rows={d.orgs.map((o) => [
            <span key="n" style={{ paddingLeft: o.parentId ? 14 : 0 }}>
              {o.parentId && '↳ '}
              {o.name}
            </span>,
            o.type,
            o.country ? countryByCode(o.country).name : '—',
            o.plan,
            <Cell key="s">{o.status}</Cell>,
            <OrganizationEdit key={`e-${o.id}`} organization={o} networks={networks} />,
          ])}
        />
      </div>
    </>
  );
}
