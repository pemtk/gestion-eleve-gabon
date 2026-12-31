import { Input } from '~/components/ui';

export interface Person {
  staffId: string;
  amount: string | null;
}

/** Personnes concernées par une rubrique : tout le personnel (null), ou un choix avec un montant propre. */
export function PayItemPeople({
  people,
  chosen,
  onChange,
  withAmount,
}: {
  people: { id: string; name: string }[];
  chosen: Person[] | null;
  onChange: (chosen: Person[] | null) => void;
  withAmount: boolean;
}) {
  const find = (id: string) => chosen?.find((person) => person.staffId === id);
  return (
    <fieldset className="flex flex-col gap-2 text-[14px]">
      <legend className="mb-1.5 text-[12.5px] text-neutral-700">Pour qui</legend>
      {[true, false].map((everyone) => (
        <label key={String(everyone)} className="flex items-center gap-2.5">
          <input
            type="radio"
            name="scope"
            checked={everyone === (chosen === null)}
            onChange={() => onChange(everyone ? null : [])}
            className="h-4 w-4 accent-accent"
          />
          {everyone ? 'Tout le personnel payé' : 'Certaines personnes'}
        </label>
      ))}
      {chosen && (
        <ul className="max-h-56 overflow-y-auto rounded-md border border-divider px-3 py-1.5">
          {people.map((person) => {
            const entry = find(person.id);
            return (
              <li key={person.id} className="flex min-h-10 items-center gap-2">
                <label className="flex flex-1 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={!!entry}
                    onChange={() =>
                      onChange(
                        entry
                          ? chosen.filter((other) => other !== entry)
                          : [...chosen, { staffId: person.id, amount: null }],
                      )
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  {person.name}
                </label>
                {entry && withAmount && (
                  <Input
                    aria-label={`Montant propre à ${person.name}`}
                    placeholder="Autre montant"
                    inputMode="decimal"
                    value={entry.amount ?? ''}
                    onChange={(e) =>
                      onChange(
                        chosen.map((other) =>
                          other === entry ? { ...entry, amount: e.target.value || null } : other,
                        ),
                      )
                    }
                    className="!w-36"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
