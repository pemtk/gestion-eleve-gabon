import { useState } from 'react';
import { Chips, Field, Input } from '~/components/ui';
import type { ClassRow } from '~/lib/types';

const LEVELS = ['Primaire', 'Collège', 'Lycée'];

/** Champs d'une classe, pour la création comme pour la modification. */
export function ClassFields({ row }: { row?: ClassRow }) {
  const [level, setLevel] = useState(row?.level ?? 'Collège');
  return (
    <>
      <input type="hidden" name="level" value={level} />
      <Field label="Niveau">
        <Chips name="level-ui" options={LEVELS} value={level} onChange={setLevel} />
      </Field>
      <Field label="Nom de la classe">
        <Input name="name" defaultValue={row?.name} placeholder="Ex. 6ème A" required />
      </Field>
      <Field label="Capacité maximale">
        <Input
          name="capacity"
          type="number"
          min={1}
          defaultValue={row?.capacity ?? 40}
          className="tnum"
          required
        />
      </Field>
    </>
  );
}
