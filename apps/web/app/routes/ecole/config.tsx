import type { SchoolAccess, SubjectCoefficients } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { ActionNotice, Tabs } from '~/components/ui';
import { spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { configActions } from '~/lib/school-config.server';
import type { ClassRow, TeacherRow } from '~/lib/types';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/config';
import type { Assignment, Year } from '../../components/config/types';
import { YearsTab } from '../../components/config/YearsTab';
import { ClassesTab } from '../../components/config/ClassesTab';
import { AssignmentsTab } from '../../components/config/AssignmentsTab';
import { CoefficientsTab } from '../../components/config/CoefficientsTab';
import { PhotosTab } from '../../components/config/PhotosTab';

const TABS = ['annees', 'classes', 'affect', 'coefs', 'photos'] as const;

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const t = new URL(request.url).searchParams.get('tab');
  const access = await api.get<SchoolAccess>('/school/access');
  // L'année et les photos se règlent par la direction.
  const tabs = access.full ? TABS : TABS.filter((x) => x !== 'annees' && x !== 'photos');
  const [years, classes, assignments, teachers, coefficients, photos] = await Promise.all([
    api.get<Year[]>('/school/years'),
    api.get<ClassRow[]>('/school/classes'),
    api.get<Assignment[]>('/school/assignments'),
    api.get<TeacherRow[]>('/school/teachers'),
    api.get<SubjectCoefficients[]>('/school/coefficients'),
    access.full
      ? api.get<{ proofVisibleToParents: boolean }>('/school/photo-settings')
      : { proofVisibleToParents: false },
  ]);
  return {
    tab: tabs.find((x) => x === t) ?? tabs[0]!,
    full: access.full,
    years,
    classes,
    assignments,
    teachers,
    coefficients,
    photos,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  return (await configActions[str(fd, 'intent')]?.(api, fd)) ?? null;
}

export default function Config({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const link = (tab: string) => `/ecole/configuration?tab=${tab}`;
  return (
    <>
      <PageHeader kicker={`Configuration · ${school}`} title="Année, classes et affectations" />
      <Tabs
        items={[
          ...(d.full
            ? [{ to: link('annees'), label: 'Années scolaires', active: d.tab === 'annees' }]
            : []),
          {
            to: link('classes'),
            label: 'Classes',
            badge: String(d.classes.length),
            active: d.tab === 'classes',
          },
          { to: link('affect'), label: 'Affectations enseignants', active: d.tab === 'affect' },
          { to: link('coefs'), label: 'Coefficients', active: d.tab === 'coefs' },
          ...(d.full ? [{ to: link('photos'), label: 'Photos', active: d.tab === 'photos' }] : []),
        ]}
      />
      <ActionNotice result={actionData ?? undefined} />
      {d.tab === 'annees' && <YearsTab years={d.years} />}
      {d.tab === 'classes' && <ClassesTab classes={d.classes} />}
      {d.tab === 'affect' && (
        <AssignmentsTab
          year={d.years.find((year) => year.active)}
          classes={d.classes}
          teachers={d.teachers}
          assignments={d.assignments}
        />
      )}
      {d.tab === 'coefs' && <CoefficientsTab classes={d.classes} subjects={d.coefficients} />}
      {d.tab === 'photos' && <PhotosTab proofVisibleToParents={d.photos.proofVisibleToParents} />}
    </>
  );
}
