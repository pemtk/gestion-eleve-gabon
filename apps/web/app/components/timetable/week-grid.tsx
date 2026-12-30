import { minutesOf, SCHOOL_DAYS, WEEKDAY_LABELS, type TimetableEntry } from '@sge/shared';
import { Icon } from '~/components/icon';

/** Bornes de l'axe horaire : 7h–18h par défaut, élargi si un créneau dépasse. */
function bounds(entries: TimetableEntry[]): [number, number] {
  let lo = 7 * 60;
  let hi = 18 * 60;
  for (const e of entries) {
    lo = Math.min(lo, minutesOf(e.startTime));
    hi = Math.max(hi, minutesOf(e.endTime));
  }
  return [lo, hi];
}

/**
 * Grille hebdomadaire visuelle : une colonne par jour (lundi–samedi), les créneaux
 * positionnés proportionnellement à leurs horaires. Lecture ou édition selon les rappels fournis.
 */
export function WeekGrid({
  entries,
  onAdd,
  onEdit,
  readonly = false,
}: {
  entries: TimetableEntry[];
  onAdd?: (dayOfWeek: number) => void;
  onEdit?: (entry: TimetableEntry) => void;
  readonly?: boolean;
}) {
  const recurring = entries.filter((e) => e.dayOfWeek != null);
  const [lo, hi] = bounds(recurring);
  const span = hi - lo;
  const hours: number[] = [];
  for (let h = Math.floor(lo / 60); h <= Math.ceil(hi / 60); h++) hours.push(h);
  return (
    <div className="flex min-w-[720px]">
      <div
        className="relative mt-7 w-12 shrink-0 text-right text-[11px] text-neutral-600"
        style={{ height: '640px' }}
      >
        {hours.map((h) => (
          <span
            key={h}
            className="absolute right-2 -translate-y-1/2"
            style={{ top: `${((h * 60 - lo) / span) * 100}%` }}
          >
            {h}h
          </span>
        ))}
      </div>
      {SCHOOL_DAYS.map((day) => (
        <div key={day} className="flex-1 border-l border-divider">
          <div className="flex h-7 items-center justify-between border-b border-divider px-2">
            <span className="text-[12px] font-semibold tracking-wide text-neutral-700 uppercase">
              {WEEKDAY_LABELS[day]}
            </span>
            {onAdd && (
              <button
                type="button"
                onClick={() => onAdd(day)}
                aria-label={`Ajouter un créneau le ${WEEKDAY_LABELS[day]}`}
                className="rounded p-0.5 text-accent-800 hover:bg-accent-100"
              >
                <Icon name="plus" size={15} />
              </button>
            )}
          </div>
          <div className="relative" style={{ height: '640px' }}>
            {hours.map((h) => (
              <div
                key={h}
                className="absolute right-0 left-0 border-t border-divider/60"
                style={{ top: `${((h * 60 - lo) / span) * 100}%` }}
              />
            ))}
            {recurring
              .filter((e) => e.dayOfWeek === day)
              .map((e) => (
                <button
                  key={e.id}
                  type="button"
                  disabled={readonly}
                  onClick={() => onEdit?.(e)}
                  className="absolute right-1 left-1 overflow-hidden rounded-md border border-accent-400 bg-accent-100 px-1.5 py-1 text-left text-[11.5px] leading-tight text-accent-900 hover:border-accent-600 disabled:cursor-default"
                  style={{
                    top: `${((minutesOf(e.startTime) - lo) / span) * 100}%`,
                    height: `max(${((minutesOf(e.endTime) - minutesOf(e.startTime)) / span) * 100}%, 26px)`,
                  }}
                >
                  <span className="block font-semibold">{e.subject}</span>
                  <span className="block">
                    {e.startTime} – {e.endTime}
                  </span>
                  {e.teacherName && <span className="block italic">{e.teacherName}</span>}
                  {e.room && <span className="block text-neutral-700">{e.room}</span>}
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}
