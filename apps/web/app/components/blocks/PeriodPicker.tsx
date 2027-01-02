import { useSearchParams } from 'react-router';
import { Input } from '../ui';

/** Choix d'un jour ou d'un mois, conservé dans l'adresse de la page. */
export function PeriodPicker({
  type,
  name,
  value,
  label,
  max,
}: {
  type: 'date' | 'month';
  name: string;
  value: string;
  label: string;
  max?: string;
}) {
  const [, setParams] = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-[13px] text-neutral-700">
      {label}
      <Input
        type={type}
        value={value}
        max={max}
        className="tnum !w-auto"
        onChange={(e) => {
          const next = e.target.value;
          if (next)
            setParams(
              (params) => {
                params.set(name, next);
                params.delete('page');
                return params;
              },
              { preventScrollReset: true },
            );
        }}
      />
    </label>
  );
}
