import { Icon } from '~/components/icon';
import { Section } from '~/components/ui';

export interface ReceivedAnnouncement {
  id: string;
  title: string;
  message: string;
  from: string;
  target: string | null;
  when: string;
  mine: boolean;
  attachment: { id: string; name: string } | null;
}

/** Annonces reçues de l'école et annonces envoyées à ses classes. */
export function AnnouncementList({ announcements }: { announcements: ReceivedAnnouncement[] }) {
  if (!announcements.length) return null;
  return (
    <Section title="Reçues et envoyées" className="max-w-2xl">
      {announcements.map((a) => (
        <article key={a.id} className="border-t border-divider py-3 text-[14px]">
          <p className="text-[12.5px] text-neutral-600">
            {[a.mine ? 'Envoyée par vous' : a.from, a.target, a.when].filter(Boolean).join(' · ')}
          </p>
          {a.title && <h3 className="text-[19px]">{a.title}</h3>}
          <p className="whitespace-pre-line text-neutral-800">{a.message}</p>
          {a.attachment && (
            <a
              href={`/fichiers/${a.attachment.id}`}
              download
              className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-accent-800"
            >
              <Icon name="paperclip" size={13} />
              {a.attachment.name}
            </a>
          )}
        </article>
      ))}
    </Section>
  );
}
