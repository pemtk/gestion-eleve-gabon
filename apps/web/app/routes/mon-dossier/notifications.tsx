import { Form, Link } from 'react-router';
import { STAFF_FILE_TAB, type NoticeKind } from '@sge/shared';
import { EmptyState, PageHeader } from '~/components/blocks';
import { Icon } from '~/components/icon';
import { ActionNotice, Button, Section, cx } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { fileSpaceOf } from '~/lib/my-file';
import type { Route } from './+types/notifications';

interface NoticeRow {
  id: string;
  icon: string;
  text: string;
  kind: NoticeKind | null;
  when: string;
  target: string;
  read: boolean;
}

/** Notifications de la personne connectée, dans l'espace où elle travaille. */
export async function loader({ request, url }: Route.LoaderArgs) {
  const { space, home } = fileSpaceOf(url.pathname);
  const api = await spaceApi(request, space);
  const rows = await api.get<NoticeRow[]>('/notifications');
  return {
    notices: rows.map(({ kind, target, ...row }) => {
      const tab = kind && STAFF_FILE_TAB[kind];
      // Une adresse de l'application mobile ne mène nulle part ici : pas de lien dans ce cas.
      const page = target.startsWith(`/${space}/`) ? target : null;
      return { ...row, to: tab ? `${home}?tab=${tab}` : page };
    }),
  };
}

export async function action({ request, url }: Route.ActionArgs) {
  const api = await spaceApi(request, fileSpaceOf(url.pathname).space);
  return run(() => api.post('/notifications/read-all'), 'Tout est marqué comme lu.');
}

export default function Notifications({
  loaderData: { notices },
  actionData,
}: Route.ComponentProps) {
  return (
    <>
      <PageHeader
        kicker="Alertes"
        title="Notifications"
        action={
          notices.some((notice) => !notice.read) && (
            <Form method="post">
              <Button type="submit" variant="secondary" icon="check">
                Tout marquer comme lu
              </Button>
            </Form>
          )
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      {!notices.length && <EmptyState icon="bell" title="Aucune notification" />}
      {notices.length > 0 && (
        <Section>
          <ul>
            {notices.map((notice) => (
              <li
                key={notice.id}
                className="flex items-start gap-3 border-b border-divider py-3 text-[14px] last:border-b-0"
              >
                <Icon name={notice.icon} size={17} className="mt-0.5 flex-none text-accent-700" />
                <div className="min-w-0 flex-1">
                  <span className={cx(!notice.read && 'font-semibold')}>
                    {notice.to ? <Link to={notice.to}>{notice.text}</Link> : notice.text}
                  </span>
                  <span className="tnum block text-[12px] text-neutral-600">
                    {notice.when}
                    {!notice.read && ' · non lu'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
