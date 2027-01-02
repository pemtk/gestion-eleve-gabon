import { STUDENT_IMPORT_COLUMNS, type CsvStudentRow } from '@sge/shared';
import { Button, Field, Input } from '~/components/ui';

/** Correction d'une ligne du fichier, toutes colonnes comprises ; l'erreur restante se met à jour à chaque frappe. */
export function ReviewRowEditor({
  row,
  onFix,
  onDone,
}: {
  row: CsvStudentRow;
  onFix: (line: number, patch: Partial<CsvStudentRow>) => void;
  onDone: () => void;
}) {
  return (
    <div className="border-b border-divider bg-accent-100/60 p-4">
      <p className="mb-3 text-[13.5px]">
        Ligne <span className="tnum">{row.line}</span> : {row.error ?? 'valide'}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {STUDENT_IMPORT_COLUMNS.map(({ key, label }) => (
          <Field key={key} label={label}>
            <Input
              value={row[key]}
              onChange={(event) => onFix(row.line, { [key]: event.target.value })}
            />
          </Field>
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <Button onClick={onDone}>Terminer</Button>
      </div>
    </div>
  );
}
