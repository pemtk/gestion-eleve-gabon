import { redirect, useActionData } from 'react-router';
import { PageHeader } from '~/components/blocks';
import { FollowUpTable } from '~/components/teacher/FollowUpTable';
import { TaskCorrections } from '~/components/teacher/TaskCorrections';
import type { FollowUpRow, FollowUpTask } from '~/components/teacher/types';
import { LinkButton, Notice, Tag } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/task-follow-up';

export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'enseignant');
  return api.get<{
    task: FollowUpTask;
    rows: FollowUpRow[];
    doubts: number;
  }>(`/me/teacher/tasks/${encodeURIComponent(params.taskId)}/follow-up`);
}

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'enseignant');
  const fd = await request.formData();
  const path = `/me/teacher/tasks/${encodeURIComponent(params.taskId)}`;
  if (str(fd, 'intent') === 'update')
    return run(
      () =>
        api.patch(path, {
          title: str(fd, 'title'),
          description: str(fd, 'description'),
          due: str(fd, 'due'),
        }),
      'Tâche corrigée : les élèves voient la nouvelle version.',
    );
  if (str(fd, 'intent') === 'delete') {
    const removed = await run(() => api.del(path), 'Tâche supprimée.');
    return removed.data.ok ? redirect('/enseignant/taches') : removed;
  }
  return run(
    () => api.post(`${path}/invalidate/${encodeURIComponent(str(fd, 'studentId'))}`),
    'Tâche invalidée : l’élève doit la refaire, ses points sont annulés.',
  );
}

/** Suivi d'une tâche : chaque élève de la classe, son temps, son auto-évaluation et sa preuve. */
export default function TaskFollowUp({ loaderData: { task, rows, doubts } }: Route.ComponentProps) {
  const result = useActionData<typeof action>();
  const started = rows.some((r) => r.status !== 'none');
  const done = rows.filter((r) => r.status === 'done').length;
  return (
    <>
      <PageHeader
        kicker={`Tâches › ${task.className}`}
        title={task.title}
        action={
          <LinkButton variant="secondary" to="/enseignant/taches" icon="arrow-left">
            Retour aux tâches
          </LinkButton>
        }
      />
      {result &&
        (result.ok ? (
          <Notice>{result.message}</Notice>
        ) : (
          <Notice tone="error">{result.error}</Notice>
        ))}
      <p className="flex flex-wrap items-center gap-3 text-[14px] text-neutral-700">
        <span>Échéance : {task.due}</span>
        <span>
          <span className="tnum">{done}</span> sur <span className="tnum">{rows.length}</span>{' '}
          terminées
        </span>
        {doubts > 0 && (
          <Tag tone="warn">
            {doubts} élève{doubts > 1 ? 's' : ''} avec des doutes
          </Tag>
        )}
      </p>
      {task.description && (
        <p className="max-w-3xl text-[14px] whitespace-pre-line">{task.description}</p>
      )}
      <TaskCorrections task={task} started={started} />
      <FollowUpTable rows={rows} />
    </>
  );
}
