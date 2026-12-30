import type { StaffEvent } from '@sge/shared';
import { Section } from '~/components/ui';
import { dayLabel } from '~/lib/date';

/** Historique d'un dossier : ce qui a changé, quand, par qui et pourquoi. */
export function HistoryTab({ events }: { events: StaffEvent[] }) {
  return (
    <Section title="Historique">
      {!events.length && (
        <p className="py-4 text-[14px] text-neutral-700">Aucun changement enregistré.</p>
      )}
      <ol>
        {events.map((event) => (
          <li key={event.id} className="border-b border-divider py-2.5 text-[14px]">
            <div>
              {event.label}
              {(event.from || event.to) && (
                <span className="text-neutral-700">
                  {' : '}
                  {event.from && event.to
                    ? `${event.from} → ${event.to}`
                    : (event.to ?? `${event.from} (retiré)`)}
                </span>
              )}
            </div>
            <div className="tnum text-[12px] text-neutral-600">
              {[dayLabel(event.at), event.author, event.reason && `Motif : ${event.reason}`]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
