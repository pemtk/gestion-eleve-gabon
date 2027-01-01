import { useLocalSearchParams } from 'expo-router';
import { Loading } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { EditTaskForm } from './components/EditTaskForm';
import type { PublishedTask } from './types';

/** Corriger une tâche déjà publiée, ou la supprimer tant qu'aucun élève ne l'a commencée. */
export function EditTaskScreen() {
  const { task: id } = useLocalSearchParams<{ task: string }>();
  const { data, error } = useApi<{ task: PublishedTask; rows: { status: string }[] }>(
    `/me/teacher/tasks/${id}/follow-up`,
  );
  if (!data) return <Loading error={error} />;
  return <EditTaskForm task={data.task} started={data.rows.some((row) => row.status !== 'none')} />;
}
