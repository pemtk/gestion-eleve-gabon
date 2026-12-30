import { useActionData } from 'react-router';
import { reachLabel, type Reach } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { AnnouncementForm } from '~/components/teacher/AnnouncementForm';
import { AnnouncementList, type ReceivedAnnouncement } from '~/components/teacher/AnnouncementList';
import { ClassPicker } from '~/components/teacher/ClassPicker';
import { NoClass } from '~/components/teacher/NoClass';
import { Notice } from '~/components/ui';
import { run } from '~/lib/api.server';
import { str } from '~/lib/form';
import { classContext } from '~/lib/teacher.server';
import type { Route } from './+types/announcements';

export async function loader({ request }: Route.LoaderArgs) {
  const { api, classes, selected } = await classContext(request);
  const [templates, announcements] = await Promise.all([
    api.get<Record<string, string>>('/me/teacher/announcement-templates'),
    api.get<ReceivedAnnouncement[]>('/me/announcements'),
  ]);
  return { classes, selected, templates, announcements };
}

export async function action({ request }: Route.ActionArgs) {
  const { api, selected } = await classContext(request);
  const fd = await request.formData();
  if (!selected) return { ok: false as const, error: 'Choisissez une de vos classes.' };
  return run(
    () =>
      api.post<Reach>('/me/teacher/announcements', {
        classId: selected.id,
        message: str(fd, 'message'),
      }),
    (r) => `Annonce envoyée : ${reachLabel(r.recipients, r.unreached)}`,
  );
}

/** Annonce à une de mes classes. */
export default function Announcements({
  loaderData: { classes, selected, templates, announcements },
}: Route.ComponentProps) {
  const result = useActionData<typeof action>();
  return (
    <>
      <PageHeader kicker="Enseignant" title="Annonces" />
      {!selected ? (
        <NoClass />
      ) : (
        <>
          <ClassPicker classes={classes} selected={selected} withSubject={false} />
          {result &&
            (result.ok ? (
              <Notice>{result.message}</Notice>
            ) : (
              <Notice tone="error">{result.error}</Notice>
            ))}
          <AnnouncementForm
            key={selected.id}
            templates={templates}
            className={selected.name}
            students={selected.students}
          />
        </>
      )}
      <AnnouncementList announcements={announcements} />
    </>
  );
}
