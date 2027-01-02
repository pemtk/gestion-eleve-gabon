import { useState } from 'react';
import { useActionData, useSearchParams } from 'react-router';
import type { TimetableEntry } from '@sge/shared';
import { Icon } from '~/components/icon';
import { Section, Select } from '~/components/ui';
import { EmptyState, PageHeader } from '~/components/blocks';
import { EntryDialog, WeekGrid, type EntryTarget } from '~/components/timetable';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/timetables';

interface ClassRow {
  id: string;
  name: string;
}
interface AssignmentRow {
  teacherId: string;
  classId: string;
  teacher: string;
  subject: string;
}

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const classId = new URL(request.url).searchParams.get('classe') ?? '';
  const [classList, assignments] = await Promise.all([
    api.get<ClassRow[]>('/school/classes'),
    api.get<AssignmentRow[]>('/school/assignments'),
  ]);
  const entries = classId
    ? await api.get<TimetableEntry[]>(`/school/classes/${classId}/timetable`)
    : [];
  const mine = assignments.filter((a) => a.classId === classId);
  return {
    classes: classList,
    classId,
    entries,
    subjects: [...new Set(mine.map((a) => a.subject))],
    teachers: [...new Map(mine.map((a) => [a.teacherId, a.teacher])).entries()].map(
      ([id, name]) => ({ id, name }),
    ),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const intent = str(fd, 'intent');
  const id = str(fd, 'id');
  const classId = new URL(request.url).searchParams.get('classe') ?? '';
  if (intent === 'delete')
    return run(() => api.del(`/school/timetable/${id}`), 'Créneau supprimé.');
  if (intent === 'cancel')
    return run(
      () => api.post(`/school/timetable/${id}/cancellations`, { date: str(fd, 'cancelDate') }),
      'Occurrence annulée.',
    );
  if (intent === 'uncancel')
    return run(
      () => api.del(`/school/timetable/${id}/cancellations/${str(fd, 'cancelDate')}`),
      'Occurrence rétablie.',
    );
  const body = {
    subject: str(fd, 'subject'),
    teacherId: str(fd, 'teacherId') || null,
    dayOfWeek: str(fd, 'date') ? null : Number(str(fd, 'dayOfWeek')) || null,
    date: str(fd, 'date') || null,
    startTime: str(fd, 'startTime'),
    endTime: str(fd, 'endTime'),
    room: str(fd, 'room') || null,
    force: str(fd, 'force') === '1',
  };
  if (intent === 'update')
    return run(() => api.patch(`/school/timetable/${id}`, body), 'Créneau modifié.');
  return run(() => api.post(`/school/classes/${classId}/timetable`, body), 'Créneau ajouté.');
}

/** Emplois du temps des classes : grille hebdomadaire saisie par l'administration, exceptions datées comprises. */
export default function Timetables({ loaderData: d }: Route.ComponentProps) {
  const [, setParams] = useSearchParams();
  const result = useActionData<typeof action>();
  const [target, setTarget] = useState<EntryTarget | null>(null);
  const current = d.classes.find((c) => c.id === d.classId);
  const recurring = d.entries.filter((e) => e.dayOfWeek != null);
  const dated = d.entries.filter((e) => e.date != null);
  return (
    <>
      <PageHeader kicker="Organisation" title="Emplois du temps" />
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] text-neutral-700">
          Classe
          <Select
            value={d.classId}
            onChange={(e) => setParams(e.target.value ? { classe: e.target.value } : {})}
            className="!w-auto"
          >
            <option value="">Choisir une classe…</option>
            {d.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        {current && (
          <span className="text-[13px] text-neutral-600">
            {recurring.length} créneaux hebdomadaires
            {dated.length > 0 && ` · ${dated.length} exceptionnel${dated.length > 1 ? 's' : ''}`}
          </span>
        )}
      </div>
      {!current ? (
        <EmptyState
          icon="calendar-days"
          title="Choisissez une classe"
          text="Sélectionnez une classe pour voir et saisir son emploi du temps."
        />
      ) : (
        <>
          <Section className="overflow-x-auto !p-0">
            <WeekGrid
              entries={recurring}
              onAdd={(dayOfWeek) => setTarget({ mode: 'create', dayOfWeek, dated: false })}
              onEdit={(entry) => setTarget({ mode: 'edit', entry })}
            />
          </Section>
          <Section>
            <div className="flex items-center justify-between">
              <h2 className="text-[20px]">Créneaux exceptionnels</h2>
              <button
                type="button"
                onClick={() => setTarget({ mode: 'create', dayOfWeek: null, dated: true })}
                className="flex items-center gap-1.5 text-[14px] text-accent-800"
              >
                <Icon name="plus" size={15} /> Ajouter une date
              </button>
            </div>
            {dated.length === 0 ? (
              <p className="text-[13px] italic text-neutral-600">
                Aucun créneau daté : la grille hebdomadaire s'applique chaque semaine.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {dated.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setTarget({ mode: 'edit', entry: e })}
                      className="flex w-full items-center gap-3 rounded-md border border-divider px-3 py-2 text-left text-[13.5px] hover:bg-neutral-200"
                    >
                      <span className="font-semibold">
                        {new Date(`${e.date}T12:00:00`).toLocaleDateString('fr-FR', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                        })}
                      </span>
                      <span>
                        {e.startTime} – {e.endTime}
                      </span>
                      <span className="flex-1">{e.subject}</span>
                      {e.teacherName && <span className="italic">{e.teacherName}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
      <EntryDialog
        target={target}
        onClose={() => setTarget(null)}
        result={result && typeof result === 'object' ? result : undefined}
        subjects={d.subjects}
        teachers={d.teachers}
      />
    </>
  );
}
