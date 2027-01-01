import { cx } from '~/components/ui';

interface Props {
  errors: number;
  onlyErrors: boolean;
  onChange: (onlyErrors: boolean) => void;
}

/** Titre de la vérification et choix des lignes affichées : à corriger, ou toutes. */
export function ReviewFilter({ errors, onlyErrors, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
      <h2 className="text-[21px]">Vérification des lignes</h2>
      <div className="flex gap-1.5">
        <FilterButton active={onlyErrors} onClick={() => onChange(true)}>
          À corriger ({errors})
        </FilterButton>
        <FilterButton active={!onlyErrors} onClick={() => onChange(false)}>
          Toutes
        </FilterButton>
      </div>
    </div>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'min-h-8 rounded-md border px-3 text-[12.5px]',
        active ? 'border-accent bg-accent-100 text-accent-800' : 'border-divider',
      )}
    >
      {children}
    </button>
  );
}
