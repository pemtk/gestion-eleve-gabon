import {
  holidayOn,
  todayIso,
  type Holiday,
  type StaffAttendanceMark,
  type StaffAttendanceRow,
  type StaffAttendanceSummary,
} from '@sge/shared';
import { AttendanceMonth } from '~/components/attendance/AttendanceMonth';
import { AttendanceSheet } from '~/components/attendance/AttendanceSheet';
import { PageHeader, PeriodPicker } from '~/components/blocks';
import { ActionNotice, Notice, Tabs } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { dayParam, monthParam, str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/attendance';

/** Présences du personnel : feuille d'un jour et bilan d'un mois. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const params = new URL(request.url).searchParams;
  const today = todayIso();
  const monthly = params.get('tab') === 'mois';
  const date = dayParam(params.get('jour'), today);
  const month = monthParam(params.get('mois'), today);
  const holidays = monthly ? [] : await api.get<Holiday[]>('/school/holidays');
  return {
    holiday: holidayOn(date, holidays)?.name ?? null,
    today,
    date,
    month,
    sheet: monthly
      ? null
      : await api.get<StaffAttendanceRow[]>(`/school/staff-attendance/day/${date}`),
    summary: monthly
      ? await api.get<StaffAttendanceSummary[]>(`/school/staff-attendance/month/${month}`)
      : null,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  return run(
    () =>
      api.put('/school/staff-attendance', {
        date: str(fd, 'date'),
        marks: JSON.parse(str(fd, 'marks')) as StaffAttendanceMark[],
      }),
    'Feuille de présence enregistrée.',
  );
}

export default function Attendance({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  return (
    <>
      <PageHeader
        kicker={`Personnel · ${school}`}
        title="Présences"
        action={
          d.sheet ? (
            <PeriodPicker type="date" name="jour" value={d.date} max={d.today} label="Jour" />
          ) : (
            <PeriodPicker
              type="month"
              name="mois"
              value={d.month}
              max={d.today.slice(0, 7)}
              label="Mois"
            />
          )
        }
      />
      <Tabs
        items={[
          { to: '/ecole/presences', label: 'Feuille du jour', active: !!d.sheet },
          { to: '/ecole/presences?tab=mois', label: 'Bilan du mois', active: !!d.summary },
        ]}
      />
      <ActionNotice result={actionData ?? undefined} />
      {d.holiday && (
        <Notice tone="info">
          Jour férié : {d.holiday}. Ne pointez que les personnes qui ont travaillé.
        </Notice>
      )}
      {d.sheet && (
        <AttendanceSheet key={JSON.stringify(d.sheet) + d.date} rows={d.sheet} date={d.date} />
      )}
      {d.summary && <AttendanceMonth rows={d.summary} />}
    </>
  );
}
