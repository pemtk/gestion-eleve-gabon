import type { PayBracket } from '@sge/shared';
import { Button, Input } from '~/components/ui';

/** Tranches d'un impôt : chaque taux porte sur la part du salaire située dans sa tranche. */
export function BracketsEditor({
  brackets,
  onChange,
}: {
  brackets: PayBracket[];
  onChange: (brackets: PayBracket[]) => void;
}) {
  const update = (index: number, change: Partial<PayBracket>) =>
    onChange(brackets.map((bracket, i) => (i === index ? { ...bracket, ...change } : bracket)));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-[12.5px] text-neutral-700">Tranches du salaire mensuel</legend>
      {brackets.map((bracket, index) => {
        const last = index === brackets.length - 1;
        return (
          <div key={index} className="flex items-center gap-2 text-[13.5px]">
            {last ? (
              <span className="flex-1">Au-delà</span>
            ) : (
              <label className="flex flex-1 items-center gap-2 whitespace-nowrap">
                Jusqu’à
                <Input
                  inputMode="decimal"
                  required
                  value={bracket.upTo ?? ''}
                  onChange={(e) => update(index, { upTo: e.target.value })}
                />
              </label>
            )}
            <label className="flex w-28 items-center gap-1.5">
              <Input
                inputMode="decimal"
                required
                aria-label={`Taux de la tranche ${index + 1}`}
                value={bracket.rate}
                onChange={(e) => update(index, { rate: e.target.value })}
              />
              %
            </label>
            <Button
              variant="ghost"
              className={last ? 'invisible' : undefined}
              aria-label={`Supprimer la tranche ${index + 1}`}
              onClick={() => onChange(brackets.filter((_, i) => i !== index))}
            >
              Retirer
            </Button>
          </div>
        );
      })}
      <Button
        variant="secondary"
        className="self-start"
        onClick={() =>
          onChange([...brackets.slice(0, -1), { upTo: '', rate: '' }, brackets.at(-1)!])
        }
      >
        Ajouter une tranche
      </Button>
    </fieldset>
  );
}
