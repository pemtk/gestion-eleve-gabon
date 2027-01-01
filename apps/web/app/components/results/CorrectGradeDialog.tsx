import type { FetcherWithComponents } from 'react-router';
import { formatGrade } from '@sge/shared';
import { Button, Dialog, Field, Input, Notice, Textarea } from '~/components/ui';

/** Note d'un élève à une évaluation ; `value` est null tant qu'elle n'est pas saisie. */
export type GradeRow = {
  id: string | null;
  student: string;
  value: number | null;
  coefficient: number;
  published: boolean;
  history: { from: number; to: number; reason: string }[];
};

/** Correction d'une note déjà publiée, avec son motif. */
export function CorrectGradeDialog({
  target,
  fetcher: f,
  onClose,
}: {
  target: GradeRow | null;
  fetcher: FetcherWithComponents<{ ok: boolean; error?: string }>;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!target}
      title={`Corriger la note de ${target?.student ?? ''}`}
      onClose={onClose}
    >
      <f.Form method="post" onSubmit={onClose} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={target?.id ?? ''} />
        <p className="text-[13.5px] text-neutral-700">
          Note publiée :{' '}
          <span className="tnum font-semibold">
            {target?.value === null || !target ? '–' : formatGrade(target.value)}/20
          </span>
          . La correction est immédiatement visible par l’élève et le parent.
        </p>
        <Field label="Nouvelle note (sur 20)">
          <Input name="value" inputMode="decimal" required className="tnum" autoFocus />
        </Field>
        <Field label="Motif de la correction (obligatoire)">
          <Textarea name="reason" required minLength={3} placeholder="Ex. Erreur de saisie" />
        </Field>
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" icon="check">
            Corriger
          </Button>
        </div>
      </f.Form>
    </Dialog>
  );
}
