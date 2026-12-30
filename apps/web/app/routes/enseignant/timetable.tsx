import { useSearchParams } from 'react-router';
import type { TimetableEntry } from '@sge/shared';
import { EmptyState, PageHeader } from '~/components/blocks';
import { WeekGrid } from '~/components/timetable';
import { Section, Select } from '~/components/ui';
import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/timetable';

interface TeacherTimetable {
  type: 'teacher';
  entries: TimetableEntry[];
  classes: { id: string; name: string }[];
}

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'enseignant');
  const classId = new URL(request.url).searchParams.get('classe') ?? '';
  const mine = await api.get<TeacherTimetable>('/me/timetable');
  if (!classId) return { ...mine, classId, entries: mine.entries };
  const entries = await api.get<TimetableEntry[]>(`/me/teacher/classes/${classId}/timetable`);
  return { ...mine, classId, entries };
}

/** Emploi du temps de l'enseignant : ses propres créneaux, ou la grille complète d'une de ses classes. */
export default function Timetable({ loaderData: d }: Route.ComponentProps) {
  const [, setParams] = useSearchParams();
  const recurring = d.entries.filter((e) => e.dayOfWeek != null);
  return (
    <>
      <PageHeader kicker="Organisation" title="Emploi du temps" />
      <label className="flex items-center gap-2 text-[13px] text-neutral-700">
        Vue
        <Select
          value={d.classId}
          onChange={(e) => setParams(e.target.value ? { classe: e.target.value } : {})}
          className="!w-auto"
        >
          <option value="">Mes cours</option>
          {d.classes.map((c) => (
            <option key={c.id} value={c.id}>
              Classe de {c.name}
            </option>
          ))}
        </Select>
      </label>
      {recurring.length === 0 ? (
        <EmptyState
          icon="calendar-days"
          title="Aucun créneau"
          text={
            d.classId
              ? 'L’administration n’a pas encore saisi l’emploi du temps de cette classe.'
              : 'L’administration n’a pas encore placé vos cours dans l’emploi du temps.'
          }
        />
      ) : (
        <Section className="overflow-x-auto !p-0">
          <WeekGrid entries={recurring} readonly />
        </Section>
      )}
    </>
  );
}
