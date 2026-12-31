import { useState } from 'react';
import { Form } from 'react-router';
import { plural, type JobOpening, type StaffStructure } from '@sge/shared';
import { Button, Section, Tag, toneOf } from '~/components/ui';
import { dateLabel } from '~/lib/date';
import { OpeningForm } from './OpeningForm';

/** Un poste : où il en est, et ses actions. */
export function OpeningCard({
  opening,
  structure,
}: {
  opening: JobOpening;
  structure: StaffStructure;
}) {
  const [editing, setEditing] = useState(false);
  const state = opening.closedAt ? 'Fermé' : 'Ouvert';
  const facts = [
    opening.category,
    opening.campus,
    opening.department,
    opening.closesOn && `candidatures jusqu’au ${dateLabel(opening.closesOn)}`,
  ].filter(Boolean);
  return (
    <Section title={opening.title} note={<Tag tone={toneOf(state)}>{state}</Tag>}>
      <p className="text-[13px] text-neutral-700">{facts.join(' · ')}</p>
      <p className="tnum mt-1 text-[14px]">
        {plural(opening.open, 'candidature')} en cours · {opening.hired} / {opening.positions}{' '}
        {opening.positions > 1 ? 'places pourvues' : 'place pourvue'}
      </p>
      {opening.description && !editing && (
        <p className="mt-2 text-[14px] whitespace-pre-line">{opening.description}</p>
      )}
      {editing && (
        <div className="mt-3 border-t border-divider pt-3">
          <OpeningForm structure={structure} opening={opening} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="ghost" icon="pencil" onClick={() => setEditing((shown) => !shown)}>
          {editing ? 'Ne pas modifier' : 'Modifier'}
        </Button>
        <Form method="post">
          <input type="hidden" name="intent" value="openingState" />
          <input type="hidden" name="id" value={opening.id} />
          <input type="hidden" name="closed" value={opening.closedAt ? '' : 'on'} />
          <Button type="submit" variant="ghost">
            {opening.closedAt ? 'Rouvrir' : 'Fermer le poste'}
          </Button>
        </Form>
        {!opening.open && !opening.hired && (
          <Form method="post">
            <input type="hidden" name="intent" value="removeOpening" />
            <input type="hidden" name="id" value={opening.id} />
            <Button type="submit" variant="ghost">
              Supprimer
            </Button>
          </Form>
        )}
      </div>
    </Section>
  );
}
