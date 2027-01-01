import { DialogForm, Field, Input, Textarea } from '~/components/ui';
import type { FollowUpTask } from './types';

/** Corriger une tâche publiée, ou la supprimer tant qu'aucun élève ne l'a commencée. */
export function TaskCorrections({ task, started }: { task: FollowUpTask; started: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <DialogForm
        label="Corriger la tâche"
        icon="pencil"
        title="Corriger la tâche"
        submit="Enregistrer"
        fields={{ intent: 'update' }}
      >
        <Field label="Titre">
          <Input name="title" defaultValue={task.title} required />
        </Field>
        <Field label="Consignes">
          <Textarea name="description" rows={4} defaultValue={task.description} />
        </Field>
        <Field label="Échéance">
          <Input name="due" type="date" defaultValue={task.dueOn} className="tnum" required />
        </Field>
      </DialogForm>
      {!started && (
        <DialogForm
          label="Supprimer"
          icon="trash-2"
          title="Supprimer cette tâche ?"
          submit="Supprimer"
          fields={{ intent: 'delete' }}
        >
          <p className="text-[13.5px] text-neutral-700">
            Aucun élève ne l’a commencée : elle disparaît de leur liste.
          </p>
        </DialogForm>
      )}
    </div>
  );
}
