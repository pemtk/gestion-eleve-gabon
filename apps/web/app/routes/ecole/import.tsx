import { buildStudentCsv, plural, STUDENT_IMPORT_COLUMNS } from '@sge/shared';
import { data } from 'react-router';
import { PageHeader } from '~/components/blocks';
import { FileBanner } from '~/components/import/FileBanner';
import { downloadCsv } from '~/components/import/csv-download';
import { StudentImportDone, type StudentImportResult } from '~/components/import/StudentImportDone';
import { ImportStepper } from '~/components/import/ImportStepper';
import { ImportSummary } from '~/components/import/ImportSummary';
import { ReviewTable } from '~/components/import/ReviewTable';
import { UploadStep } from '~/components/import/UploadStep';
import { useStudentImport, type StudentImportReply } from '~/components/import/use-student-import';
import { Button, Notice } from '~/components/ui';
import { ApiError, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useManualCodes } from '~/lib/manual-codes';
import type { ClassRow, SubscriptionInfo } from '~/lib/types';
import type { Route } from './+types/import';

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const [classes, subscription] = await Promise.all([
    api.get<ClassRow[]>('/school/classes'),
    api.get<SubscriptionInfo>('/school/subscription'),
  ]);
  return { classNames: classes.map((c) => c.name), sms: subscription.features.sms };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  try {
    const result = await api.post<StudentImportResult>('/school/students/import/confirm', {
      csv: str(fd, 'csv'),
    });
    return data<StudentImportReply>({ ok: true, ...result });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return data<StudentImportReply>({ ok: false, error: error.message }, { status: error.status });
  }
}

const STEPS = ['Modèle', 'Fichier', 'Vérification', 'Validation'];
const COLUMNS = STUDENT_IMPORT_COLUMNS.map((column) => ({
  name: column.label,
  required: 'required' in column,
  hint: 'hint' in column ? column.hint : undefined,
}));

/** Import d'élèves en quatre étapes : modèle, fichier, vérification ligne par ligne, validation. */
export default function ImportStudents({ loaderData: { classNames, sms } }: Route.ComponentProps) {
  const upload = useStudentImport(classNames);
  const manualCodes = useManualCodes();
  // La classe d'exemple n'existe pas : oubliée dans le fichier, la ligne est signalée en erreur.
  const template = buildStudentCsv([
    {
      nom: 'NOM',
      prenom: 'Prénom',
      classe: 'Classe (exemple à effacer)',
      sexe: 'F',
      naissance: '15/03/2014',
      contact: 'Nom du parent',
      lien: 'Mère',
    },
  ]);
  const currentStep = upload.step === 'upload' ? 2 : 3;

  return (
    <>
      <PageHeader
        kicker="Utilisateurs › Élèves"
        title="Importer des élèves"
        action={
          <Button
            variant="secondary"
            icon="download"
            onClick={() => downloadCsv('modele_import_eleves.csv', template)}
          >
            Télécharger le modèle
          </Button>
        }
      />
      <ImportStepper steps={STEPS} current={currentStep} done={!!upload.done} />

      {upload.problem && <Notice tone="error">{upload.problem}</Notice>}
      {upload.submitError && <Notice tone="error">{upload.submitError}</Notice>}

      {upload.done ? (
        <StudentImportDone
          result={upload.done}
          sms={sms && !manualCodes}
          onRestart={upload.restart}
        />
      ) : upload.step === 'upload' ? (
        <UploadStep columns={COLUMNS} maxRows="2 000" onFile={upload.loadFile} />
      ) : (
        <>
          <FileBanner
            name={upload.fileName}
            lines={upload.rows.length}
            onChange={upload.changeFile}
          />
          <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <ReviewTable
              rows={upload.shown}
              errors={upload.errors}
              onlyErrors={upload.onlyErrors}
              onOnlyErrorsChange={upload.setOnlyErrors}
              fixing={upload.fixing}
              onFixing={upload.setFixing}
              onFix={upload.fix}
            />
            <ImportSummary
              valid={upload.valid}
              errors={upload.errors}
              disabled={upload.submitting}
              confirmLabel={`Importer ${plural(upload.valid, 'élève')}`}
              consequences={[
                {
                  icon: 'user-plus',
                  text: `${plural(upload.valid, 'élève inscrit dans sa classe', 'élèves inscrits dans leur classe')}.`,
                },
                {
                  icon: 'message-square',
                  text: manualCodes
                    ? 'Aucun SMS : les codes d’activation se remettent en main propre.'
                    : sms
                      ? 'Un SMS d’activation est envoyé aux élèves qui ont un téléphone.'
                      : 'Pas de SMS d’invitation : il est inclus à partir de la formule Standard.',
                },
              ]}
              onConfirm={upload.confirm}
            />
          </div>
        </>
      )}
    </>
  );
}
