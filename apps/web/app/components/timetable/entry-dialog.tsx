import { useEffect, useState } from 'react';
import { Form } from 'react-router';
import { WEEKDAY_LABELS, type TimetableEntry } from '@sge/shared';
import { Button, Dialog, Field, Input, Select } from '~/components/ui';
import type { ActionResult } from '~/lib/api.server';

export type EntryTarget =
  | { mode: 'create'; dayOfWeek: number | null; dated: boolean }
  | { mode: 'edit'; entry: TimetableEntry };

/**
 * Formulaire d'un créneau (ajout ou modification) : matière, enseignant, horaires, salle.
 * Un créneau est hebdomadaire (jour fixe) ou exceptionnel (date) ; les annulations
 * d'occurrences se gèrent depuis la modification d'un créneau hebdomadaire.
 */
export function EntryDialog({
  target,
  onClose,
  result,
  subjects,
  teachers,
}: {
  target: EntryTarget | null;
  onClose: () => void;
  result?: ActionResult;
  subjects: string[];
  teachers: { id: string; name: string }[];
}) {
  const [dated, setDated] = useState(false);
  // Le résultat d'un créneau précédent ne s'affiche pas sur le suivant.
  const [seen, setSeen] = useState<ActionResult>();
  const failure = result !== seen && result && !result.ok ? result : null;
  useEffect(() => {
    setSeen(result);
    if (target) setDated(target.mode === 'create' ? target.dated : target.entry.date != null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  useEffect(() => {
    if (result?.ok) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  if (!target) return null;
  const editing = target.mode === 'edit' ? target.entry : null;
  const day = target.mode === 'create' ? target.dayOfWeek : (editing?.dayOfWeek ?? null);
  return (
    <Dialog open title={editing ? 'Modifier le créneau' : 'Nouveau créneau'} onClose={onClose}>
      <Form method="post" className="flex flex-col gap-3">
        <input type="hidden" name="intent" value={editing ? 'update' : 'create'} />
        {editing && <input type="hidden" name="id" value={editing.id} />}
        {!editing && day != null && <input type="hidden" name="dayOfWeek" value={day} />}
        <Field label="Matière">
          <Input
            name="subject"
            required
            list="timetable-subjects"
            defaultValue={editing?.subject ?? ''}
            placeholder="Mathématiques"
          />
          <datalist id="timetable-subjects">
            {subjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        <Field label="Enseignant" hint="Facultatif : l'affectation peut venir plus tard.">
          <Select name="teacherId" defaultValue={editing?.teacherId ?? ''}>
            <option value="">— Non précisé —</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-center gap-2 text-[13.5px]">
          <input
            type="checkbox"
            id="dated"
            checked={dated}
            disabled={editing != null}
            onChange={(e) => setDated(e.target.checked)}
          />
          <label htmlFor="dated">Créneau exceptionnel (une date précise)</label>
        </div>
        {dated ? (
          <Field label="Date">
            <Input type="date" name="date" required defaultValue={editing?.date ?? ''} />
          </Field>
        ) : (
          day != null && (
            <p className="text-[13px] text-neutral-700">
              Chaque semaine le <strong>{WEEKDAY_LABELS[day]}</strong>
            </p>
          )
        )}
        {dated && editing && <input type="hidden" name="date" value={editing.date ?? ''} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Début">
            <Input type="time" name="startTime" required defaultValue={editing?.startTime ?? ''} />
          </Field>
          <Field label="Fin">
            <Input type="time" name="endTime" required defaultValue={editing?.endTime ?? ''} />
          </Field>
        </div>
        <Field label="Salle" hint="Facultatif">
          <Input name="room" defaultValue={editing?.room ?? ''} placeholder="Salle 12" />
        </Field>
        {failure && (
          <p role="alert" className="text-[13px] text-accent-800">
            {failure.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          {failure?.code === 'TIMETABLE_CONFLICT' && (
            <Button type="submit" variant="secondary" name="force" value="1">
              Garder quand même
            </Button>
          )}
          <Button type="submit">{editing ? 'Enregistrer' : 'Ajouter'}</Button>
        </div>
      </Form>
      {editing && <DangerZone entry={editing} />}
    </Dialog>
  );
}

/** Suppression du créneau et annulation d'occurrences (créneaux hebdomadaires). */
function DangerZone({ entry }: { entry: TimetableEntry }) {
  return (
    <div className="flex flex-col gap-2 border-t border-divider pt-3">
      {entry.dayOfWeek != null && (
        <Form method="post" className="flex items-end gap-2">
          <input type="hidden" name="intent" value="cancel" />
          <input type="hidden" name="id" value={entry.id} />
          <Field label="Annuler une occurrence" className="flex-1">
            <Input type="date" name="cancelDate" required />
          </Field>
          <Button type="submit" variant="secondary">
            Annuler ce jour-là
          </Button>
        </Form>
      )}
      {entry.cancellations.length > 0 && (
        <ul className="flex flex-col gap-1 text-[13px]">
          {entry.cancellations.map((d) => (
            <li key={d} className="flex items-center justify-between">
              <span>
                Annulé le{' '}
                {new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { dateStyle: 'long' })}
              </span>
              <Form method="post">
                <input type="hidden" name="intent" value="uncancel" />
                <input type="hidden" name="id" value={entry.id} />
                <input type="hidden" name="cancelDate" value={d} />
                <Button type="submit" variant="secondary">
                  Rétablir
                </Button>
              </Form>
            </li>
          ))}
        </ul>
      )}
      <Form
        method="post"
        onSubmit={(e) => {
          if (!confirm('Supprimer définitivement ce créneau ?')) e.preventDefault();
        }}
      >
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="id" value={entry.id} />
        <Button type="submit" variant="secondary">
          Supprimer le créneau
        </Button>
      </Form>
    </div>
  );
}
