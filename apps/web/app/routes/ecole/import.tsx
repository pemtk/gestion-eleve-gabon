import { plural, STUDENT_CSV_HEADER } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { FileBanner } from '~/components/import/FileBanner';
import { downloadCsv } from '~/components/import/csv-download';
import { ImportDone } from '~/components/import/ImportDone';
import { ImportStepper } from '~/components/import/ImportStepper';
import { ImportSummary } from '~/components/import/ImportSummary';
import { ReviewTable } from '~/components/import/ReviewTable';
import { UploadStep } from '~/components/import/UploadStep';
import { useStudentImport } from '~/components/import/use-student-import';
import { Button, Notice } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useManualCodes } from '~/lib/manual-codes';
import { invited } from '~/lib/manual-codes.server';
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
  return run(
    () =>
      api.post<{ imported: number; skipped: number }>('/school/students/import/confirm', {
        csv: str(fd, 'csv'),
      }),
    (r) =>
      invited(
        `Import terminé : ${r.imported} compte${r.imported > 1 ? 's' : ''} créé${r.imported > 1 ? 's' : ''}${r.skipped ? `, ${r.skipped} ligne${r.skipped > 1 ? 's' : ''} ignorée${r.skipped > 1 ? 's' : ''}` : ''}.`,
        'Chaque élève active son compte avec le code SMS.',
      ),
  );
}

const STEPS = ['Modèle', 'Fichier', 'Vérification', 'Validation'];
const COLUMNS = ['nom', 'prénom', 'téléphone', 'classe'].map((name) => ({ name, required: true }));

/** Import d'élèves en quatre étapes : modèle, fichier, vérification ligne par ligne, validation. */
export default function ImportStudents({ loaderData: { classNames, sms } }: Route.ComponentProps) {
  const upload = useStudentImport(classNames);
  const manualCodes = useManualCodes();
  // La ligne d'exemple n'a pas de vrai numéro : oubliée dans le fichier, elle est signalée en erreur.
  const template = `${STUDENT_CSV_HEADER}\nNom,Prénom,+236 XX XX XX XX,${classNames[0] ?? '3ème B'}`;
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
      <ImportStepper steps={STEPS} current={currentStep} done={upload.done} />

      {upload.problem && <Notice tone="error">{upload.problem}</Notice>}
      {upload.submitError && <Notice tone="error">{upload.submitError}</Notice>}

      {upload.done ? (
        <ImportDone
          title={`${plural(upload.valid, 'élève')} ${upload.valid > 1 ? 'importés' : 'importé'}`}
          back={{ to: '/ecole', label: 'Retour au tableau de bord' }}
          onRestart={upload.restart}
        >
          {manualCodes
            ? 'Les comptes sont créés. Chaque code se crée dans la page « Codes d’activation ».'
            : sms
              ? 'Les comptes sont créés. Les SMS d’activation partent l’un après l’autre ; vous pouvez fermer cette page. La liste des élèves indique ceux dont le SMS n’est pas parti.'
              : 'Les comptes sont créés. Chaque élève active le sien dans l’application, avec « Code SMS » et son numéro.'}
        </ImportDone>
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
                  text: `${plural(upload.valid, 'compte élève créé et rattaché à sa classe', 'comptes élèves créés et rattachés à leur classe')}.`,
                },
                {
                  icon: 'message-square',
                  text: manualCodes
                    ? 'Aucun SMS : les codes d’activation se remettent en main propre.'
                    : sms
                      ? 'Un SMS d’activation est envoyé à chaque numéro.'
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
