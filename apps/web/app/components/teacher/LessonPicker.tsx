import { useSearchParams } from 'react-router';
import type { RollLesson } from '@sge/shared';
import { Select } from '~/components/ui';

/** Cours dont on fait l'appel, d'après l'emploi du temps du jour ; « fait » signale un appel déjà enregistré. */
export function LessonPicker({
  lessons,
  selected,
}: {
  lessons: RollLesson[];
  selected: RollLesson;
}) {
  const [, setParams] = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-[13px] text-neutral-700">
      Cours
      <Select
        value={selected.lesson}
        onChange={(event) =>
          setParams((params) => {
            params.set('cours', event.target.value);
            return params;
          })
        }
        className="tnum !w-auto"
      >
        {lessons.map((row) => (
          <option key={row.lesson} value={row.lesson}>
            {lessonLabel(row)}
            {row.done ? ' (fait)' : ''}
          </option>
        ))}
      </Select>
    </label>
  );
}

/** « 08:00 – 10:00 · Mathématiques », ou la matière seule sans emploi du temps. */
export const lessonLabel = ({ lesson, subject }: RollLesson) =>
  lesson && lesson !== subject ? `${lesson} · ${subject}` : subject || 'Journée';
