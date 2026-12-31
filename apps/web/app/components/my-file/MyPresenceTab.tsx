import type { MyPresence } from '@sge/shared';
import { EmptyState, PeriodPicker } from '~/components/blocks';
import { Section, Tag } from '~/components/ui';
import { dateLabel } from '~/lib/date';

const ROW =
  'tnum flex items-start gap-3 border-b border-divider py-2.5 text-[14px] last:border-b-0';
const hours = (minutes: number) =>
  `${String(Math.round((minutes / 60) * 100) / 100).replace('.', ',')} h`;

/** Jours pointés du mois et, pour un enseignant, ses cours et les heures validées. */
export function MyPresenceTab({
  presence: { days, sessions },
  month,
  today,
  teaches,
}: {
  presence: MyPresence;
  month: string;
  today: string;
  teaches: boolean;
}) {
  const validated = sessions.reduce(
    (sum, session) => sum + (session.validated ? session.minutes : 0),
    0,
  );
  return (
    <>
      <PeriodPicker type="month" name="mois" value={month} label="Mois" max={today.slice(0, 7)} />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="Jours pointés">
          {!days.length && <EmptyState icon="calendar-check" title="Aucun pointage ce mois-ci" />}
          <ul>
            {days.map((day) => (
              <li key={day.date} className={ROW}>
                <div className="min-w-0 flex-1">
                  {dateLabel(day.date)}
                  <span className="block text-[12.5px] text-neutral-600">
                    {[
                      day.minutes && `${day.minutes} min`,
                      day.status !== 'Présent' && day.justified && 'justifié',
                      day.note,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <Tag tone={day.status === 'Absent' && !day.justified ? 'warn' : 'n'}>
                  {day.status}
                </Tag>
              </li>
            ))}
          </ul>
        </Section>
        {teaches && (
          <Section title="Mes cours" note={`${hours(validated)} validées`}>
            {!sessions.length && <EmptyState icon="clock" title="Aucun cours ce mois-ci" />}
            <ul>
              {sessions.map((session) => (
                <li
                  key={`${session.date}-${session.startTime}-${session.className}`}
                  className={ROW}
                >
                  <div className="min-w-0 flex-1">
                    {dateLabel(session.date)}, {session.startTime} à {session.endTime}
                    <span className="block text-[12.5px] text-neutral-600">
                      {session.className} · {session.subject}
                    </span>
                  </div>
                  <Tag tone={session.validated ? 'hi' : 'n'}>
                    {session.validated ? 'Heures validées' : session.status}
                  </Tag>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </>
  );
}
