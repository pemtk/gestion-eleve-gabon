import { plural } from '@sge/shared';
import { ImportDone } from './ImportDone';

export interface StudentImportResult {
  imported: number;
  skippedRows: { line: number; reason: string }[];
}

/** Fin de l'import d'élèves : combien sont inscrits, quelles lignes ne l'ont pas été et pourquoi. */
export function StudentImportDone({
  result,
  sms,
  onRestart,
}: {
  result: StudentImportResult;
  sms: boolean;
  onRestart: () => void;
}) {
  const { imported, skippedRows } = result;
  return (
    <ImportDone
      title={`${plural(imported, 'élève')} ${imported > 1 ? 'inscrits' : 'inscrit'}`}
      back={{ to: '/ecole/utilisateurs', label: 'Voir les élèves' }}
      onRestart={onRestart}
    >
      <p>
        {sms
          ? 'Les élèves qui ont un téléphone reçoivent leur SMS d’activation l’un après l’autre ; vous pouvez fermer cette page.'
          : 'Les élèves qui ont un téléphone ont un compte à activer ; les autres sont suivis sans compte.'}{' '}
        Chaque fiche porte un code à remettre aux parents.
      </p>
      {skippedRows.length > 0 && (
        <div className="w-full text-left">
          <p className="font-semibold">
            {plural(skippedRows.length, 'ligne non importée', 'lignes non importées')}
          </p>
          <ul className="max-h-60 overflow-y-auto">
            {skippedRows.map(({ line, reason }) => (
              <li key={line} className="border-t border-divider py-1.5">
                Ligne <span className="tnum">{line}</span> : {reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </ImportDone>
  );
}
