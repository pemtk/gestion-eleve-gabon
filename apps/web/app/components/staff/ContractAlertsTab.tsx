import { Form, Link } from 'react-router';
import type { ContractAlert } from '@sge/shared';
import { DataGrid } from '~/components/blocks';
import { Button, Field, Input, Section, Tag, toneOf } from '~/components/ui';
import { dateLabel } from '~/lib/date';

/** Contrats à signer, bientôt finis ou finis sans renouvellement, et réglage du délai d'alerte. */
export function ContractAlertsTab({
  alerts,
  alertDays,
  canConfigure,
  canOpenContracts,
}: {
  alerts: ContractAlert[];
  alertDays: number;
  canConfigure: boolean;
  canOpenContracts: boolean;
}) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)]">
      <DataGrid
        columns="minmax(0,1.5fr) minmax(0,1.3fr) minmax(0,1.2fr) minmax(0,1.5fr)"
        head={['Personne', 'Contrat', 'Fin', 'État']}
        empty="Aucun contrat à traiter."
        rows={alerts.map((alert) => [
          <Link
            key="name"
            to={`/ecole/personnel/${alert.staffId}${canOpenContracts ? '?tab=contrats' : ''}`}
          >
            {alert.staffName}
          </Link>,
          <span key="contract">
            {alert.type}
            <span className="block text-[12px] text-neutral-600">{alert.reference}</span>
          </span>,
          dateLabel(alert.endDate),
          <Tag key="state" tone={toneOf(alert.state)}>
            {alert.state}
          </Tag>,
        ])}
      />
      {canConfigure && (
        <Section title="Délai d’alerte">
          <Form method="post" className="flex flex-col gap-3">
            <input type="hidden" name="intent" value="settings" />
            <Field label="Prévenir combien de jours avant la fin d’un contrat ?">
              <Input
                type="number"
                name="contractAlertDays"
                min={1}
                max={365}
                defaultValue={alertDays}
                required
              />
            </Field>
            <Button type="submit" icon="check">
              Enregistrer
            </Button>
          </Form>
        </Section>
      )}
    </div>
  );
}
