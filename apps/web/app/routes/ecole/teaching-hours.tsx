import { payableTeacher, plural, todayIso, type TeachingHours } from '@sge/shared';
import { PageHeader, PeriodPicker } from '~/components/blocks';
import { HoursTable } from '~/components/teaching-hours/HoursTable';
import { TeacherHours } from '~/components/teaching-hours/TeacherHours';
import { ActionNotice } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { monthParam, str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/teaching-hours';

/** Heures de cours d'un mois : suivi des cours prévus aux emplois du temps et validation avant la paie. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const params = new URL(request.url).searchParams;
  const today = todayIso();
  const month = monthParam(params.get('mois'), today);
  const { rows, sessions, teachers } = await api.get<TeachingHours>(
    `/school/teaching-hours/${month}`,
  );
  const row = rows.find((x) => x.teacherId === params.get('prof')) ?? null;
  return {
    today,
    month,
    rows,
    row,
    teachers,
    // Seuls les cours de l'enseignant ouvert partent vers le navigateur.
    sessions: row
      ? sessions.filter(
          (session) =>
            session.teacherId === row.teacherId || payableTeacher(session, today) === row.teacherId,
        )
      : [],
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const target = { teacherId: str(fd, 'teacherId'), month: str(fd, 'month') };
  const validated = (r: { count: number }) =>
    `${plural(r.count, 'cours validé', 'cours validés')}.`;
  switch (str(fd, 'intent')) {
    case 'record':
      return run(
        () =>
          api.put('/school/teaching-sessions', {
            entryId: str(fd, 'entryId'),
            date: str(fd, 'date'),
            status: str(fd, 'status') || null,
            substituteId: str(fd, 'substituteId') || null,
            heldOn: str(fd, 'heldOn') || null,
          }),
        'Cours mis à jour.',
      );
    case 'recordAll':
      return run(
        () => api.post<{ count: number }>('/school/teaching-hours/record-all', target),
        (r) => `${plural(r.count, 'cours marqué donné', 'cours marqués donnés')}.`,
      );
    case 'validate':
      return run(
        () => api.post<{ count: number }>('/school/teaching-hours/validate', target),
        validated,
      );
    case 'reopen':
      return run(
        () => api.post('/school/teaching-hours/reopen', { ...target, reason: str(fd, 'reason') }),
        'Validation rouverte.',
      );
  }
  return null;
}

export default function TeachingHoursPage({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  return (
    <>
      <PageHeader
        kicker={`Enseignants · ${school}`}
        title="Heures de cours"
        action={<PeriodPicker type="month" name="mois" value={d.month} label="Mois" />}
      />
      <ActionNotice result={actionData ?? undefined} />
      {d.row && (
        <TeacherHours
          key={`${d.row.teacherId}${d.month}`}
          row={d.row}
          sessions={d.sessions}
          teachers={d.teachers}
          month={d.month}
          today={d.today}
        />
      )}
      <HoursTable rows={d.rows} month={d.month} />
    </>
  );
}
