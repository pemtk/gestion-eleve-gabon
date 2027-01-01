import { redirect } from 'react-router';
import {
  isOpenApplication,
  todayIso,
  type RecruitmentBoard,
  type StaffStructure,
} from '@sge/shared';
import { EmptyState, KpiGrid, PageHeader } from '~/components/blocks';
import { ApplicationForm } from '~/components/recruitment/ApplicationForm';
import { ApplicationsTable } from '~/components/recruitment/ApplicationsTable';
import { applicationBody, openingBody } from '~/components/recruitment/form-data';
import { OpeningCard } from '~/components/recruitment/OpeningCard';
import { OpeningForm } from '~/components/recruitment/OpeningForm';
import { ActionNotice, Section, Tabs } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/recruitment';

const TABS = ['candidatures', 'terminees', 'postes'] as const;

/** Recrutement : candidatures en cours, candidatures terminées et postes à pourvoir. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const [board, structure] = await Promise.all([
    api.get<RecruitmentBoard>('/school/recruitment'),
    api.get<StaffStructure>('/school/staff-structure'),
  ]);
  const asked = new URL(request.url).searchParams.get('tab');
  return {
    ...board,
    structure,
    tab: TABS.find((tab) => tab === asked) ?? 'candidatures',
    today: todayIso(),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const opening = `/school/job-openings/${encodeURIComponent(str(fd, 'id'))}`;
  switch (str(fd, 'intent')) {
    case 'application':
      return run(async () => {
        const { id } = await api.post<{ id: string }>(
          '/school/job-applications',
          applicationBody(fd),
        );
        throw redirect(`/ecole/recrutement/${id}`);
      }, '');
    case 'opening':
      return run(() => api.post('/school/job-openings', openingBody(fd)), 'Poste ouvert.');
    case 'updateOpening':
      return run(() => api.put(opening, openingBody(fd)), 'Poste modifié.');
    case 'openingState': {
      const closed = str(fd, 'closed') === 'on';
      return run(
        () => api.put(`${opening}/state`, { closed }),
        closed ? 'Poste fermé : il ne reçoit plus de candidature.' : 'Poste rouvert.',
      );
    }
    case 'removeOpening':
      return run(() => api.del(opening), 'Poste supprimé.');
  }
  return null;
}

export default function Recruitment({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const current = d.applications.filter((row) => isOpenApplication(row.status));
  const ended = d.applications.filter((row) => !isOpenApplication(row.status));
  const openings = d.openings.filter((opening) => !opening.closedAt);
  const places = openings.reduce(
    (sum, opening) => sum + Math.max(0, opening.positions - opening.hired),
    0,
  );
  const layout = 'grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]';
  const tab = (key: (typeof TABS)[number], label: string, count: number) => ({
    to: `/ecole/recrutement?tab=${key}`,
    label,
    badge: String(count),
    active: d.tab === key,
  });
  return (
    <>
      <PageHeader kicker={`Personnel · ${school}`} title="Recrutement" />
      <ActionNotice result={actionData ?? undefined} />
      <KpiGrid
        kpis={[
          {
            icon: 'briefcase',
            label: 'Places à pourvoir',
            value: String(places),
            unit: '',
            sub: 'sur les postes ouverts',
          },
          {
            icon: 'user-search',
            label: 'Candidatures en cours',
            value: String(current.length),
            unit: '',
            sub: 'à examiner ou à décider',
          },
          {
            icon: 'calendar-days',
            label: 'Entretiens prévus',
            value: String(current.filter((row) => row.nextInterview).length),
            unit: '',
            sub: 'personnes à rencontrer',
          },
        ]}
      />
      <Tabs
        items={[
          tab('candidatures', 'En cours', current.length),
          tab('terminees', 'Terminées', ended.length),
          tab('postes', 'Postes', d.openings.length),
        ]}
      />
      {d.tab === 'candidatures' && (
        <div className={layout}>
          <ApplicationsTable applications={current} />
          <Section title="Nouvelle candidature">
            <ApplicationForm openings={d.openings} today={d.today} />
          </Section>
        </div>
      )}
      {d.tab === 'terminees' && <ApplicationsTable applications={ended} />}
      {d.tab === 'postes' && (
        <div className={layout}>
          <div className="flex flex-col gap-4">
            {!d.openings.length && <EmptyState icon="briefcase" title="Aucun poste ouvert" />}
            {d.openings.map((opening) => (
              <OpeningCard key={opening.id} opening={opening} structure={d.structure} />
            ))}
          </div>
          <Section title="Nouveau poste">
            <OpeningForm key={d.openings.length} structure={d.structure} />
          </Section>
        </div>
      )}
    </>
  );
}
