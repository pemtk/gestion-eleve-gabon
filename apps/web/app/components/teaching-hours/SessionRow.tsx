import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { SESSION_STATUSES, durationLabel, type TeachingSession } from '@sge/shared';
import { Button, Field, Input, Select, Tag } from '~/components/ui';
import { dateLabel } from '~/lib/date';

/** Un cours prévu et ce qui s'est passé : dispensé, annulé, reporté ou remplacé. */
export function SessionRow({
  session,
  teacherId,
  teachers,
  today,
}: {
  session: TeachingSession;
  /** Enseignant affiché : il peut être le remplaçant. */
  teacherId: string;
  teachers: { id: string; name: string }[];
  today: string;
}) {
  const busy = useNavigation().state !== 'idle';
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<string>(session.status ?? 'Dispensé');
  const future = session.date > today;
  const substitute = session.teacherId !== teacherId;
  // Un cours à venir peut seulement être annulé ou reporté.
  const choices = SESSION_STATUSES.filter(
    (name) => !future || name === 'Annulé' || name === 'Reporté',
  );
  const detail = substitute
    ? `Remplacement de ${session.teacherName}`
    : session.substituteName
      ? `Remplacé par ${session.substituteName}`
      : session.heldOn && `Reporté au ${dateLabel(session.heldOn)}`;
  return (
    <li className="border-b border-divider py-2.5 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <div className="tnum min-w-0 basis-full text-[14px] sm:flex-1 sm:basis-0">
          {dateLabel(session.date)}, {session.startTime} à {session.endTime}
          <span className="block text-[12.5px] text-neutral-600">
            {[session.className, session.subject, durationLabel(session.minutes), detail]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <Tag tone={session.validated ? 'hi' : !session.status && !future ? 'warn' : 'n'}>
          {session.status ?? (future ? 'À venir' : 'À suivre')}
          {session.validated && ', validé'}
        </Tag>
        {!session.validated && (
          <Button
            variant="ghost"
            aria-expanded={editing}
            aria-label={`Modifier le cours du ${dateLabel(session.date)}, ${session.startTime}`}
            onClick={() => {
              setStatus(session.status ?? choices[0]!);
              setEditing(!editing);
            }}
          >
            {editing ? 'Fermer' : 'Modifier'}
          </Button>
        )}
      </div>
      {editing && (
        <Form
          method="post"
          className="mt-2.5 flex flex-wrap items-end gap-3"
          onSubmit={() => setTimeout(() => setEditing(false), 0)}
        >
          <input type="hidden" name="intent" value="record" />
          <input type="hidden" name="entryId" value={session.entryId} />
          <input type="hidden" name="date" value={session.date} />
          <Field label="Ce cours a été" className="w-full sm:w-44">
            <Select name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {choices.map((name) => (
                <option key={name}>{name}</option>
              ))}
              {session.status && <option value="">Effacer le suivi</option>}
            </Select>
          </Field>
          {status === 'Remplacé' && (
            <Field label="Remplaçant" className="w-full sm:w-60">
              <Select name="substituteId" required defaultValue={session.substituteId ?? ''}>
                <option value="" disabled>
                  Choisir
                </option>
                {teachers
                  .filter((teacher) => teacher.id !== session.teacherId)
                  .map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
          {status === 'Reporté' && (
            <Field label="Nouvelle date" className="w-full sm:w-44">
              <Input type="date" name="heldOn" required defaultValue={session.heldOn ?? ''} />
            </Field>
          )}
          <Button type="submit" disabled={busy}>
            Enregistrer
          </Button>
        </Form>
      )}
    </li>
  );
}
