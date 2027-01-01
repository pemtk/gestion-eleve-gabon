import { Form, Link } from 'react-router';
import { STAFF_CHANGE_LABELS, type StaffChangeRequest } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { ReasonButton } from '~/components/payments/ReasonButton';
import { Button, Section } from '~/components/ui';
import { dayLabel } from '~/lib/date';

/** Coordonnées que le personnel demande à modifier : l'ancienne et la nouvelle valeur, puis la réponse de l'école. */
export function ChangeRequestsTab({
  requests,
  canOpenPortal,
}: {
  requests: StaffChangeRequest[];
  canOpenPortal: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {!requests.length && (
        <EmptyState
          icon="circle-check"
          title="Aucune demande en attente"
          text="Le personnel demande ici la modification de ses coordonnées, depuis « Mon dossier »."
        />
      )}
      {requests.map((request) => (
        <Section key={request.id}>
          <h2 className="text-[20px]">
            <Link to={`/ecole/personnel/${request.staffId}`}>{request.staffName}</Link>
          </h2>
          <p className="tnum text-[12.5px] text-neutral-600">
            Demandé le {dayLabel(request.createdAt)}
          </p>
          <dl className="tnum mt-3 grid gap-2 text-[14px]">
            {request.changes.map(({ field, from, to }) => (
              <div key={field} className="grid gap-x-4 sm:grid-cols-[180px_1fr]">
                <dt className="text-neutral-700">{STAFF_CHANGE_LABELS[field]}</dt>
                <dd>
                  <span className="text-neutral-600 line-through">{from || 'Non renseigné'}</span>
                  <span className="block font-semibold">{to || 'À effacer'}</span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Form method="post">
              <input type="hidden" name="intent" value="decideChange" />
              <input type="hidden" name="id" value={request.id} />
              <input type="hidden" name="accepted" value="on" />
              <Button type="submit" icon="check">
                Accepter
              </Button>
            </Form>
            <ReasonButton
              label="Refuser"
              title={`Refuser la demande de ${request.staffName}`}
              intent="decideChange"
              id={request.id}
              hint="La personne lit ce motif dans « Mon dossier »."
            />
          </div>
        </Section>
      ))}
      {canOpenPortal && (
        <Section title="Ouvrir « Mon dossier » aux enseignants">
          <Form method="post" className="flex flex-wrap items-center gap-3 text-[14px]">
            <input type="hidden" name="intent" value="openTeachers" />
            <span className="min-w-[240px] flex-1 text-neutral-700">
              Chaque enseignant qui a un compte retrouve son dossier dans son espace habituel. Pour
              une autre personne, ouvrez l’accès depuis sa fiche.
            </span>
            <Button type="submit" variant="secondary">
              Ouvrir à tous les enseignants
            </Button>
          </Form>
        </Section>
      )}
    </div>
  );
}
