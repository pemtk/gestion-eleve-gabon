import { Form } from 'react-router';
import {
  plural,
  type ContractAlert,
  type StaffListResult,
  type StaffStructure,
  type StaffSummary,
} from '@sge/shared';
import { KpiGrid, PageHeader } from '~/components/blocks';
import { ContractAlertsTab } from '~/components/staff/ContractAlertsTab';
import { campusBody } from '~/components/staff/form-data';
import { StaffFilters } from '~/components/staff/StaffFilters';
import { StaffTable } from '~/components/staff/StaffTable';
import { StructureTab } from '~/components/staff/StructureTab';
import { ActionNotice, Button, LinkButton, Notice, Tabs } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/staff';

const TABS = ['dossiers', 'contrats', 'organisation'] as const;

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
  const [list, summary, structure, alerts] = await Promise.all([
    api.get<StaffListResult>(`/school/staff?${query}`),
    api.get<StaffSummary>('/school/staff-summary'),
    api.get<StaffStructure>('/school/staff-structure'),
    api.get<ContractAlert[]>('/school/staff-contracts'),
  ]);
  params.delete('page');
  return {
    tab: TABS.find((tab) => tab === params.get('tab')) ?? 'dossiers',
    list,
    summary,
    structure,
    alerts,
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
  const link = (tab: string) => `/ecole/personnel?tab=${tab}`;
  return (
    <>
      <PageHeader
        kicker={`Personnel · ${school}`}
        title="Ressources humaines"
        action={
          <LinkButton to="/ecole/personnel/nouveau" icon="user-plus">
            Nouveau dossier
          </LinkButton>
        }
      />
      <KpiGrid
        kpis={[
          {
            icon: 'users',
            label: 'En poste',
            value: String(summary.active),
            unit: '',
            sub: 'dossiers non archivés',
          },
          {
            icon: 'graduation-cap',
            label: 'Enseignants',
            value: String(summary.teachers),
            unit: '',
            sub: `sur ${plural(summary.active, 'personne')}`,
          },
          {
            icon: 'user-x',
            label: 'Indisponibles',
            value: String(summary.unavailable),
            unit: '',
            sub: 'en congé ou suspendus',
          },
          {
            icon: 'file-text',
            label: 'Contrats à traiter',
            value: String(summary.contractsToHandle),
            unit: '',
            sub: 'à signer ou à renouveler',
          },
        ]}
      />
      <Tabs
        items={[
          { to: link('dossiers'), label: 'Dossiers', active: d.tab === 'dossiers' },
          {
            to: link('contrats'),
            label: 'Contrats à traiter',
            badge: String(d.alerts.length),
            active: d.tab === 'contrats',
          },
          {
            to: link('organisation'),
            label: 'Campus et départements',
            active: d.tab === 'organisation',
          },
        ]}
      />
      <ActionNotice result={actionData ?? undefined} />
      {d.tab === 'dossiers' && (
        <>
          {summary.teachersWithoutFile > 0 && (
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
        <ContractAlertsTab alerts={d.alerts} alertDays={d.structure.contractAlertDays} />
      )}
      {d.tab === 'organisation' && <StructureTab structure={d.structure} />}
    </>
  );
}
