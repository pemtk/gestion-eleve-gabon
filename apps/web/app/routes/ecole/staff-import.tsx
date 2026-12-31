import {
  STAFF_CATEGORIES,
  STAFF_IMPORT_COLUMNS,
  STAFF_IMPORT_MAX_ROWS,
  buildStaffCsv,
  plural,
  type StaffImportResult,
  type StaffStructure,
} from '@sge/shared';
import { data } from 'react-router';
import { PageHeader } from '~/components/blocks';
import { FileBanner } from '~/components/import/FileBanner';
import { ImportStepper } from '~/components/import/ImportStepper';
import { ImportSummary } from '~/components/import/ImportSummary';
import { UploadStep } from '~/components/import/UploadStep';
import { downloadCsv } from '~/components/import/csv-download';
import { StaffImportDone } from '~/components/staff-import/StaffImportDone';
import { StaffImportReview } from '~/components/staff-import/StaffImportReview';
import { useStaffImport, type StaffImportReply } from '~/components/staff-import/use-staff-import';
import { Button, Notice } from '~/components/ui';
import { ApiError, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/staff-import';

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  return { structure: await api.get<StaffStructure>('/school/staff-structure') };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const path = str(fd, 'intent') === 'import' ? '' : '/check';
  try {
    const rows: unknown = JSON.parse(str(fd, 'rows'));
    const result = await api.post<StaffImportResult>(`/school/staff-import${path}`, { rows });
    return data<StaffImportReply>({ ...result, ok: true });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return data<StaffImportReply>({ ok: false, error: error.message }, { status: error.status });
  }
}

const STEPS = ['Modèle', 'Fichier', 'Vérification', 'Validation'];
const COLUMNS = STAFF_IMPORT_COLUMNS.map((column) => ({
  name: column.label,
  required: 'required' in column,
  hint:
    column.key === 'category'
      ? STAFF_CATEGORIES.join(', ')
      : 'hint' in column
        ? column.hint
        : undefined,
}));

/** Import du personnel en quatre étapes : modèle, fichier, vérification ligne par ligne, validation. */
export default function ImportStaff({ loaderData: { structure } }: Route.ComponentProps) {
  const upload = useStaffImport();
  const school = useSchoolName();
  const { accepted, rejected } = upload;
  const step = !upload.rows.length ? 2 : 3;

  return (
    <>
      <PageHeader
        kicker={`Personnel · ${school}`}
        title="Importer le personnel"
        action={
          <Button
            variant="secondary"
            icon="download"
            onClick={() => downloadCsv('modele_import_personnel.csv', buildStaffCsv())}
          >
            Télécharger le modèle
          </Button>
        }
      />
      <ImportStepper steps={STEPS} current={step} done={!!upload.done} />
      {upload.problem && <Notice tone="error">{upload.problem}</Notice>}

      {upload.done ? (
        <StaffImportDone result={upload.done} rejected={rejected} onRestart={upload.restart} />
      ) : step === 2 ? (
        <UploadStep
          columns={COLUMNS}
          maxRows={String(STAFF_IMPORT_MAX_ROWS)}
          onFile={(file) => void upload.loadFile(file)}
        />
      ) : (
        <>
          <FileBanner name={upload.fileName} lines={upload.rows.length} onChange={upload.restart} />
          {upload.refusedOnSend && (
            <Notice tone="error">
              Rien n’a été enregistré : le personnel a changé depuis la vérification. Relisez les
              lignes signalées, puis importez de nouveau.
            </Notice>
          )}
          {upload.ignoredColumns.length > 0 && (
            <Notice tone="info">
              Colonnes non reprises : {upload.ignoredColumns.join(', ')}. Tous les dossiers sont
              créés avec le statut « Actif ».
            </Notice>
          )}
          {upload.checking && <Notice tone="info">Vérification des lignes en cours…</Notice>}
          {!upload.checking && !upload.reviewed && (
            <div>
              <Button variant="secondary" onClick={upload.recheck}>
                Vérifier de nouveau
              </Button>
            </div>
          )}
          {upload.reviewed && (
            <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <StaffImportReview
                rows={upload.rows}
                messages={upload.messages}
                structure={structure}
                onlyErrors={upload.onlyErrors}
                onOnlyErrorsChange={upload.setOnlyErrors}
                editing={upload.editing}
                onEditing={upload.setEditing}
                onFix={upload.fix}
              />
              <ImportSummary
                valid={accepted.length}
                errors={rejected.length}
                disabled={upload.submitting}
                confirmLabel={`Importer ${plural(accepted.length, 'personne')}`}
                consequences={[
                  {
                    icon: 'user-plus',
                    text: `${plural(accepted.length, 'dossier du personnel créé', 'dossiers du personnel créés')}, sans contrat ni salaire.`,
                  },
                  {
                    icon: 'info',
                    text: 'Personne n’est prévenu et aucun accès n’est ouvert.',
                  },
                ]}
                onConfirm={upload.confirm}
              />
            </div>
          )}
        </>
      )}
    </>
  );
}
