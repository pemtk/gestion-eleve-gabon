import { Link } from 'react-router';
import type { ThreadSummary } from '@sge/shared';
import { Icon } from '~/components/icon';
import { Section, cx } from '~/components/ui';

/** Conversations, avec le dernier message et le nombre de non-lus. */
export function ConversationList({
  threads,
  selectedId,
}: {
  threads: ThreadSummary[];
  selectedId?: string;
}) {
  return (
    <Section title="Conversations">
      {threads.map((t) => (
        <Link
          key={t.id}
          to={`/ecole/messages?t=${t.id}`}
          className={cx(
            'flex items-center gap-3 border-t border-divider py-2.5 no-underline text-text hover:bg-neutral-200',
            selectedId === t.id && 'bg-accent-100',
          )}
        >
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-accent-400 text-[13px] font-semibold text-accent-800">
            {t.initials || <Icon name={t.icon ?? 'users'} size={18} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cx('block truncate', t.unread > 0 && 'font-semibold')}>{t.name}</span>
            <span className="block text-[12px] text-neutral-600">{t.kind}</span>
            <span
              className={cx(
                'block truncate text-[13.5px]',
                t.unread > 0 ? 'text-text' : 'text-neutral-700',
              )}
            >
              {t.last}
            </span>
          </span>
          <span className="flex flex-none flex-col items-end gap-1.5 self-start pt-0.5">
            <span className="text-[12px] text-neutral-600">{t.time}</span>
            {t.unread > 0 && (
              <span
                aria-label={`${t.unread} non lu${t.unread > 1 ? 's' : ''}`}
                className="inline-flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-accent-200 px-1.5 text-[12px] font-semibold text-accent-800"
              >
                {t.unread}
              </span>
            )}
          </span>
        </Link>
      ))}
      {!threads.length && (
        <p className="text-[13.5px] italic text-neutral-600">Aucune conversation pour l’instant.</p>
      )}
    </Section>
  );
}
