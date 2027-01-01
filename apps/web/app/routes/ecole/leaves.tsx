import {
  PENDING_LEAVE,
  plural,
  type HolidaysInput,
  type LeaveRules,
  type LeaveSettings,
  type StaffLeave,
  type StaffStructure,
} from '@sge/shared';
import { EmptyState, PageHeader } from '~/components/blocks';
import { CreditForm } from '~/components/leave/CreditForm';
import { HolidaysForm } from '~/components/leave/HolidaysForm';
import { LeaveCard } from '~/components/leave/LeaveCard';
import { LeaveForm } from '~/components/leave/LeaveForm';
import { LeaveSettingsForm } from '~/components/leave/LeaveSettingsForm';
import { ActionNotice, Tabs } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { leaveAction } from '~/lib/leave-actions.server';
import { useSchoolAccess } from '~/lib/school-access';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/leaves';

const TABS = ['demandes', 'traites', 'regles'] as const;

/** Congés et permissions du personnel : demandes à traiter, décisions passées et règles de l'école. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const wanted = new URL(request.url).searchParams.get('tab');
  const [leaves, settings, structure] = await Promise.all([
    api.get<StaffLeave[]>('/school/staff-leaves'),
    api.get<LeaveRules>('/school/leave-settings'),
    api.get<StaffStructure>('/school/staff-structure'),
  ]);
  return {
    tab: TABS.find((tab) => tab === wanted) ?? 'demandes',
    leaves,
    settings,
    people: structure.managers,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  if (str(fd, 'intent') === 'settings')
    return run(
      () => api.put('/school/leave-settings', JSON.parse(str(fd, 'settings')) as LeaveSettings),
      'Règles enregistrées : elles s’appliquent aux prochaines demandes.',
    );
  if (str(fd, 'intent') === 'holidays')
    return run(
      () =>
        api.put<{ adjusted: number }>('/school/holidays', {
          holidays: JSON.parse(str(fd, 'holidays')) as HolidaysInput['holidays'],
        }),
      ({ adjusted }) =>
        `Jours fériés enregistrés${adjusted ? `, ${plural(adjusted, 'congé recalculé', 'congés recalculés')}` : ''}.`,
    );
  return leaveAction(api, fd);
}

export default function Leaves({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const { can } = useSchoolAccess();
  const isPending = (leave: StaffLeave) => PENDING_LEAVE.includes(leave.status);
  const pending = d.leaves.filter(isPending);
  const shown = d.tab === 'demandes' ? pending : d.leaves.filter((leave) => !isPending(leave));
  const settingsOpen = d.tab === 'regles' && can('staff.settings');
  return (
    <>
      <PageHeader kicker={`Personnel · ${school}`} title="Congés et permissions" />
      <Tabs
        items={[
          {
            to: '/ecole/conges',
            label: 'À traiter',
            badge: String(pending.length),
            active: d.tab === 'demandes',
          },
          { to: '/ecole/conges?tab=traites', label: 'Traités', active: d.tab === 'traites' },
          ...(can('staff.settings')
            ? [{ to: '/ecole/conges?tab=regles', label: 'Règles', active: d.tab === 'regles' }]
            : []),
        ]}
      />
      <ActionNotice result={actionData ?? undefined} />
      {settingsOpen ? (
        <div className="flex flex-col gap-8">
          <LeaveSettingsForm settings={d.settings} />
          <HolidaysForm key={JSON.stringify(d.settings.holidays)} holidays={d.settings.holidays} />
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            {!shown.length && (
              <EmptyState
                icon="calendar-check"
                title={
                  d.tab === 'demandes'
                    ? 'Aucune demande à traiter'
                    : 'Aucun congé traité pour le moment'
                }
              />
            )}
            {shown.map((leave) => (
              <LeaveCard key={leave.id} leave={leave} reviewRequired={d.settings.reviewRequired} />
            ))}
          </div>
          <div className="flex flex-col gap-5">
            <LeaveForm key={d.leaves.length} settings={d.settings} people={d.people} />
            {can('leave.approve') && <CreditForm people={d.people} />}
          </div>
        </div>
      )}
    </>
  );
}
