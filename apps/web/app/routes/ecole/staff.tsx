import { Form } from 'react-router';
import {
  plural,
  type ContractAlert,
  type SchoolAccess,
  type StaffChangeRequest,
  type StaffListResult,
  type StaffStructure,
  type StaffSummary,
} from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { ChangeRequestsTab } from '~/components/staff/ChangeRequestsTab';
import { ContractAlertsTab } from '~/components/staff/ContractAlertsTab';
import { campusBody } from '~/components/staff/form-data';
import { StaffFilters } from '~/components/staff/StaffFilters';
import { StaffKpis } from '~/components/staff/StaffKpis';
import { StaffTable } from '~/components/staff/StaffTable';
import { StructureTab } from '~/components/staff/StructureTab';
import { ActionNotice, Button, LinkButton, Notice, Tabs } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useSchoolAccess } from '~/lib/school-access';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/staff';

const TABS = ['dossiers', 'contrats', 'demandes', 'organisation'] as const;

/** Personnel de l'établissement : dossiers, contrats à traiter, campus et départements. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const params = new URL(request.url).searchParams;
  const get = (key: string) => params.get(key) ?? '';
  const left = get('status') === 'Parti';
  const filters = {
    q: get('q'),
    category: get('category'),
    status: left ? '' : get('status'),
    campusId: get('campusId'),
    archived: left,
  };
  const query = new URLSearchParams({
    ...filters,
    archived: String(left),
    page: get('page') || '1',
  });
  const access = await api.get<SchoolAccess>('/school/access');
  const [list, summary, structure, alerts, changes] = await Promise.all([
    api.get<StaffListResult>(`/school/staff?${query}`),
    api.get<StaffSummary>('/school/staff-summary'),
    api.get<StaffStructure>('/school/staff-structure'),
    api.get<ContractAlert[]>('/school/staff-contracts'),
    access.permissions.includes('staff.write')
      ? api.get<StaffChangeRequest[]>('/school/staff-changes')
      : [],
  ]);
  params.delete('page');
  return {
    tab: TABS.find((tab) => tab === params.get('tab')) ?? 'dossiers',
    list,
    summary,
    structure,
    alerts,
    changes,
    filters,
    search: params.toString(),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const id = encodeURIComponent(str(fd, 'id'));
  switch (str(fd, 'intent')) {
    case 'fromTeachers':
      return run(
        () => api.post<{ created: number }>('/school/staff-from-teachers'),
        (r) => `${plural(r.created, 'dossier créé', 'dossiers créés')} depuis les enseignants.`,
      );
    case 'openTeachers':
      return run(
        () => api.post<{ count: number }>('/school/staff-portal/teachers'),
        (r) =>
          r.count
            ? `« Mon dossier » est ouvert à ${plural(r.count, 'enseignant')}.`
            : '« Mon dossier » est déjà ouvert à tous les enseignants qui ont un compte.',
      );
    case 'decideChange':
      return run(
        () =>
          api.post(`/school/staff-changes/${id}/decide`, {
            accepted: str(fd, 'accepted') === 'on',
            note: str(fd, 'reason'),
          }),
        'Réponse enregistrée : la personne est prévenue.',
      );
    case 'settings':
      return run(
        () =>
          api.put('/school/staff-settings', {
            contractAlertDays: Number(str(fd, 'contractAlertDays')),
          }),
        'Délai d’alerte enregistré.',
      );
    case 'campus':
      return run(() => api.post('/school/campuses', campusBody(fd)), 'Campus ajouté.');
    case 'updateCampus':
      return run(() => api.put(`/school/campuses/${id}`, campusBody(fd)), 'Campus modifié.');
    case 'department':
      return run(
        () => api.post('/school/departments', { name: str(fd, 'name') }),
        'Département ajouté.',
      );
    case 'removeCampus':
      return run(() => api.del(`/school/campuses/${id}`), 'Campus supprimé.');
    case 'removeDepartment':
      return run(() => api.del(`/school/departments/${id}`), 'Département supprimé.');
  }
  return null;
}

export default function Staff({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const { summary } = d;
  const { can, campusId } = useSchoolAccess();
  const link = (tab: string) => `/ecole/personnel?tab=${tab}`;
  return (
    <>
      <PageHeader
        kicker={`Personnel · ${school}`}
        title="Ressources humaines"
        action={
          can('staff.write') && (
            <div className="flex flex-wrap gap-2">
              <LinkButton variant="secondary" to="/ecole/personnel/import" icon="upload">
                Importer un fichier
              </LinkButton>
              <LinkButton to="/ecole/personnel/nouveau" icon="user-plus">
                Nouveau dossier
              </LinkButton>
            </div>
          )
        }
      />
      <StaffKpis summary={summary} />
      <Tabs
        items={[
          { to: link('dossiers'), label: 'Dossiers', active: d.tab === 'dossiers' },
          {
            to: link('contrats'),
            label: 'Contrats à traiter',
            badge: String(d.alerts.length),
            active: d.tab === 'contrats',
          },
          ...(can('staff.write')
            ? [
                {
                  to: link('demandes'),
                  label: 'Demandes du personnel',
                  badge: String(d.changes.length),
                  active: d.tab === 'demandes',
                },
              ]
            : []),
          ...(can('staff.settings')
            ? [
                {
                  to: link('organisation'),
                  label: 'Campus et départements',
                  active: d.tab === 'organisation',
                },
              ]
            : []),
        ]}
      />
      <ActionNotice result={actionData ?? undefined} />
      {d.tab === 'dossiers' && (
        <>
          {summary.teachersWithoutFile > 0 && can('staff.write') && !campusId && (
            <Notice tone="info">
              <Form method="post" className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="intent" value="fromTeachers" />
                <span className="flex-1">
                  {plural(summary.teachersWithoutFile, 'enseignant')} de l’école sans dossier du
                  personnel.
                </span>
                <Button type="submit" variant="secondary">
                  Créer les dossiers
                </Button>
              </Form>
            </Notice>
          )}
          <StaffFilters values={d.filters} campuses={d.structure.campuses} />
          <StaffTable
            list={d.list}
            pageLink={(page) => `/ecole/personnel?${d.search ? `${d.search}&` : ''}page=${page}`}
          />
          {d.list.total > 0 && (
            <div className="flex justify-end">
              <LinkButton
                variant="secondary"
                icon="download"
                reloadDocument
                to={`/ecole/personnel.csv?${d.search}`}
              >
                Exporter la liste (CSV)
              </LinkButton>
            </div>
          )}
        </>
      )}
      {d.tab === 'contrats' && (
        <ContractAlertsTab
          alerts={d.alerts}
          alertDays={d.structure.contractAlertDays}
          canConfigure={can('staff.settings')}
          canOpenContracts={can('salary.read')}
        />
      )}
      {d.tab === 'demandes' && can('staff.write') && (
        <ChangeRequestsTab requests={d.changes} canOpenPortal={can('salary.read')} />
      )}
      {d.tab === 'organisation' && can('staff.settings') && (
        <StructureTab structure={d.structure} />
      )}
    </>
  );
}
