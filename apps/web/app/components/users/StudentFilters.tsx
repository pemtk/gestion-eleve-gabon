import { Form, useSubmit } from 'react-router';
import { Button, Input, Select } from '~/components/ui';
import type { UsersData } from './types';

/** Recherche d'un élève par nom, par classe, parmi les inscrits ou les élèves partis (conservée dans l'adresse). */
export function StudentFilters({ d }: { d: UsersData }) {
  const submit = useSubmit();
  return (
    <Form
      method="get"
      role="search"
      className="flex flex-wrap items-center gap-2"
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) void submit(event.currentTarget);
      }}
    >
      <input type="hidden" name="tab" value="eleves" />
      <Input
        name="q"
        type="search"
        defaultValue={d.search}
        placeholder="Nom ou matricule"
        aria-label="Chercher un élève"
        className="sm:!w-56"
      />
      {!d.left && (
        <Select name="classe" defaultValue={d.classId} aria-label="Classe" className="!w-auto">
          <option value="">Toutes les classes</option>
          {d.classes.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </Select>
      )}
      <Select
        name="etat"
        defaultValue={d.left ? 'partis' : ''}
        aria-label="Situation"
        className="!w-auto"
      >
        <option value="">Élèves inscrits</option>
        <option value="partis">Élèves partis</option>
      </Select>
      <Button type="submit" variant="secondary" icon="search">
        Chercher
      </Button>
      <span className="text-[13px] text-neutral-600">
        <span className="tnum">{d.found}</span> élève{d.found > 1 ? 's' : ''}
      </span>
    </Form>
  );
}
