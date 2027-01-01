import { useActionData, useSearchParams } from 'react-router';
import { ATTENDANCE_STATUSES, todayIso, type RollLesson } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { AttendanceSheet } from '~/components/teacher/AttendanceSheet';
import { ClassPicker } from '~/components/teacher/ClassPicker';
import { NoClass } from '~/components/teacher/NoClass';
import type { AttendanceLine } from '~/components/teacher/types';
import { LessonPicker } from '~/components/teacher/LessonPicker';
import { Input, Notice } from '~/components/ui';
import { run } from '~/lib/api.server';
import { dayParam, str } from '~/lib/form';
import { classContext } from '~/lib/teacher.server';
import type { Route } from './+types/attendance';

export async function loader({ request }: Route.LoaderArgs) {
  const { api, classes, selected } = await classContext(request);
  const params = new URL(request.url).searchParams;
  const today = todayIso();
  const date = dayParam(params.get('date'), today);
  if (!selected)
    return { classes, selected, date, today, lessons: [], lesson: undefined, lines: [] };
  const query = `classId=${encodeURIComponent(selected.id)}&date=${date}`;
  const lessons = await api.get<RollLesson[]>(`/me/teacher/attendance/lessons?${query}`);
  const lesson =
    lessons.find((row) => row.lesson === params.get('cours')) ??
    lessons.find((row) => !row.done) ??
    lessons[0];
  const lines = await api.get<AttendanceLine[]>(
    `/me/teacher/attendance?${query}&lesson=${encodeURIComponent(lesson?.lesson ?? '')}`,
  );
  return { classes, selected, date, today, lessons, lesson, lines };
}

export async function action({ request }: Route.ActionArgs) {
  const { api, selected } = await classContext(request);
  const fd = await request.formData();
  if (!selected) return { ok: false as const, error: 'Choisissez une de vos classes.' };
  const entries = [...fd.keys()]
    .filter((key) => key.startsWith('status-'))
    .map((key) => {
      const studentId = key.slice('status-'.length);
      const status = str(fd, key);
      const justification = str(fd, `justification-${studentId}`);
      return {
        studentId,
        status,
        justification: status !== 'P' && justification ? justification : undefined,
      };
    })
    .filter((e) => (ATTENDANCE_STATUSES as readonly string[]).includes(e.status));
  return run(
    () =>
      api.post<{ saved: number; parentsNotified: number }>('/me/teacher/attendance', {
        classId: selected.id,
        date: str(fd, 'date'),
        lesson: str(fd, 'lesson'),
        entries,
      }),
    (r) =>
      `Appel enregistré pour ${r.saved} élèves` +
      (r.parentsNotified
        ? ` · ${r.parentsNotified} parent${r.parentsNotified > 1 ? 's' : ''} prévenu${r.parentsNotified > 1 ? 's' : ''}.`
        : '.'),
  );
}

/** Appel d'une classe, cours par cours, pour un jour donné (aujourd'hui par défaut, jamais un jour à venir). */
export default function Attendance({
  loaderData: { classes, selected, date, today, lessons, lesson, lines },
}: Route.ComponentProps) {
  const result = useActionData<typeof action>();
  const [params, setParams] = useSearchParams();
  return (
    <>
      <PageHeader kicker="Enseignant" title="Appel" />
      {!selected ? (
        <NoClass />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <ClassPicker classes={classes} selected={selected} withSubject={false} />
            <label className="flex items-center gap-2 text-[13px] text-neutral-700">
              Jour
              <Input
                type="date"
                value={date}
                max={today}
                onChange={(event) => {
                  const next = new URLSearchParams(params);
                  next.set('date', event.target.value);
                  next.delete('cours');
                  setParams(next);
                }}
                className="!w-auto"
              />
            </label>
            {lesson && <LessonPicker lessons={lessons} selected={lesson} />}
          </div>
          {result &&
            (result.ok ? (
              <Notice>{result.message}</Notice>
            ) : (
              <Notice tone="error">{result.error}</Notice>
            ))}
          <AttendanceSheet
            key={`${selected.id}-${date}-${lesson?.lesson}`}
            lines={lines}
            date={date}
            lesson={lesson}
          />
        </>
      )}
    </>
  );
}
