import { Form } from 'react-router';
import type { IssuedLicense, LicenseDecision } from '@sge/shared';
import { Button, LinkButton, Section, Tag, toneOf } from '~/components/ui';
import { LicenseSummary } from './LicenseSummary';

function DecisionButton({
  id,
  decision,
  label,
}: {
  id: string;
  decision: LicenseDecision;
  label: string;
}) {
  return (
    <Form
      method="post"
      onSubmit={(e) => {
        if (
          decision === 'Révoquée' &&
          !window.confirm('Révoquer cette licence ? Ce choix est définitif.')
        )
          e.preventDefault();
      }}
    >
      <input type="hidden" name="intent" value="decide" />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <Button type="submit" variant="secondary">
        {label}
      </Button>
    </Form>
  );
}

/** Une licence émise : ses conditions, son fichier et les décisions de l'éditeur. */
export function LicenseCard({ license }: { license: IssuedLicense }) {
  const { id, status } = license;
  const closed = status === 'Révoquée' || status === 'Remplacée';
  return (
    <Section>
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[21px]">{license.client}</h2>
          <div className="text-[12px] break-all text-neutral-600">
            Installation {license.installationId}
          </div>
        </div>
        <Tag tone={toneOf(status)}>{status}</Tag>
      </div>
      <LicenseSummary license={license} />
      {!closed && (
        <div className="mt-4 flex flex-wrap gap-2">
          {license.code && (
            <LinkButton to={`/admin/licence/${id}`} reloadDocument icon="download">
              Télécharger le fichier
            </LinkButton>
          )}
          {status === 'Suspendue' ? (
            <DecisionButton id={id} decision="Active" label="Rétablir" />
          ) : (
            <>
              <LinkButton variant="secondary" to={`/admin/licences?renouveler=${id}`}>
                Renouveler
              </LinkButton>
              <DecisionButton id={id} decision="Suspendue" label="Suspendre" />
            </>
          )}
          <DecisionButton id={id} decision="Révoquée" label="Révoquer" />
        </div>
      )}
    </Section>
  );
}
