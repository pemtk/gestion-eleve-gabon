import { useState } from 'react';
import { Button, FilePicker } from '~/components/ui';

/** Une image de l'école : l'actuelle, une nouvelle, ou aucune. Rien ne change avant l'enregistrement. */
export function BrandImageField({
  name,
  label,
  hint,
  current,
}: {
  name: string;
  label: string;
  hint: string;
  current: string | null;
}) {
  const [kept, setKept] = useState(current);
  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={`${name}Kept`} value={kept ?? ''} />
      {kept && (
        <div className="flex items-center gap-3">
          <img
            src={`/fichiers/${kept}`}
            alt={`${label} actuel`}
            className="h-14 max-w-40 rounded-md border border-divider bg-white object-contain p-1"
          />
          <Button variant="ghost" onClick={() => setKept(null)}>
            Retirer
          </Button>
        </div>
      )}
      <FilePicker name={name} kind="branding" label={label} />
      <p className="text-[12px] text-neutral-600">{hint}</p>
    </div>
  );
}
