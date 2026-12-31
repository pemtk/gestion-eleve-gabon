import { buildStaffCsv, plural, type StaffImportResult, type StaffImportRow } from '@sge/shared';
import { downloadCsv } from '~/components/import/csv-download';
import { ImportDone } from '~/components/import/ImportDone';
import { Button } from '~/components/ui';

interface Props {
  result: StaffImportResult;
  /** Lignes laissées de côté : elles se reprennent dans un fichier à part. */
  rejected: StaffImportRow[];
  onRestart: () => void;
}

/** Fin de l'import du personnel : dossiers créés, comptes reliés et lignes restantes. */
export function StaffImportDone({ result, rejected, onRestart }: Props) {
  return (
    <ImportDone
      title={plural(result.created, 'dossier créé', 'dossiers créés')}
      back={{ to: '/ecole/personnel', label: 'Voir le personnel' }}
      onRestart={onRestart}
    >
      <p>
        {result.linked > 0 &&
          `${plural(result.linked, 'dossier relié', 'dossiers reliés')} à un compte enseignant de l’école. `}
        Les contrats et les accès à « Mon dossier » s’ajoutent ensuite sur chaque fiche.
      </p>
      {rejected.length > 0 && (
        <>
          <p>
            {plural(rejected.length, 'ligne en erreur n’a', 'lignes en erreur n’ont')} pas été
            {rejected.length > 1 ? ' importées' : ' importée'}.
          </p>
          <Button
            variant="secondary"
            icon="download"
            onClick={() => downloadCsv('personnel_a_corriger.csv', buildStaffCsv(rejected))}
          >
            Télécharger {rejected.length > 1 ? 'ces lignes' : 'cette ligne'}
          </Button>
        </>
      )}
    </ImportDone>
  );
}
