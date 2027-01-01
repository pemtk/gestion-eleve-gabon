import { useRouter } from 'expo-router';
import { useState } from 'react';
import { DayPicker } from '@/components/day-picker';
import { B, Btn, Card, Field, Header, Muted, Screen } from '@/components/ui';
import { useSession } from '@/lib/session';
import { errorMessage } from '../format';
import type { PublishedTask } from '../types';
import { ErrorNote, SuccessNote } from './Notices';

/** Titre, consignes et échéance d'une tâche publiée ; suppression confirmée en deux touches. */
export function EditTaskForm({ task, started }: { task: PublishedTask; started: boolean }) {
  const router = useRouter();
  const { send } = useSession();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [due, setDue] = useState(task.dueOn);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const path = `/me/teacher/tasks/${task.id}`;

  const run = async (method: 'PATCH' | 'DELETE', hint: string, done: () => void, body?: object) => {
    setProblem(null);
    try {
      const { queued } = await send(method, path, body, hint);
      if (queued) setKept(true);
      else done();
    } catch (e) {
      setProblem(errorMessage(e, 'Enregistrement impossible.'));
    }
  };
  const save = () =>
    run('PATCH', `Correction de « ${title} »`, () => router.back(), { title, description, due });
  const remove = () =>
    run('DELETE', `Suppression de « ${task.title} »`, () => router.replace('/prof'));

  return (
    <Screen gap={16}>
      <Header title="Corriger la tâche" sub={task.className} close />
      <Field label="Titre" value={title} onChangeText={setTitle} />
      <Field label="Consignes" value={description} onChangeText={setDescription} multiline />
      <DayPicker label="Échéance" value={due} onChange={setDue} />
      <ErrorNote text={problem} />
      {kept && (
        <SuccessNote text="Gardé sur le téléphone : le changement partira au retour du réseau." />
      )}
      <Btn label="Enregistrer" icon="check" onPress={save} disabled={!title.trim() || kept} />
      {!started && !kept && (
        <Card style={{ gap: 10 }}>
          <B semi>Supprimer la tâche</B>
          <Muted>Aucun élève ne l’a commencée : elle disparaît de leur liste.</Muted>
          <Btn
            variant="secondary"
            size="md"
            icon="trash-2"
            label={asking ? 'Confirmer la suppression' : 'Supprimer'}
            onPress={asking ? remove : () => setAsking(true)}
          />
        </Card>
      )}
    </Screen>
  );
}
