import { monthLabel, type Payslip } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { AdjustmentsPanel } from '~/components/payroll/AdjustmentsPanel';
import { adjustmentBody } from '~/components/payroll/form-data';
import { PayslipView } from '~/components/payroll/PayslipView';
import { ActionNotice, LinkButton, Notice, Section } from '~/components/ui';
import { ApiError, run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/payslip';

/** Bulletin d'une personne : détail du calcul, éléments du mois et PDF une fois la paie clôturée. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  try {
    return {
      slip: await api.get<Payslip>(`/school/payslips/${encodeURIComponent(params.slipId)}`),
    };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new Response('Bulletin introuvable.', { status: 404 });
    throw e;
  }
}

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  switch (str(fd, 'intent')) {
    case 'adjustment':
      return run(
        () =>
          api.post(
            `/school/payslips/${encodeURIComponent(params.slipId)}/adjustments`,
            adjustmentBody(fd),
          ),
        'Élément ajouté, paie recalculée.',
      );
    case 'removeAdjustment':
      return run(
        () => api.del(`/school/pay-adjustments/${encodeURIComponent(str(fd, 'id'))}`),
        'Élément retiré, paie recalculée.',
      );
  }
  return null;
}

export default function PayslipPage({ loaderData: { slip }, actionData }: Route.ComponentProps) {
  const draft = slip.status === 'Brouillon';
  return (
    <>
      <PageHeader
        kicker={`Bulletin · ${monthLabel(slip.month)} · ${slip.status}`}
        title={slip.name}
        action={
          <>
            {slip.status === 'Clôturée' && (
              <LinkButton
                to={`/ecole/bulletins.pdf?bulletin=${slip.id}`}
                reloadDocument
                icon="download"
              >
                Télécharger (PDF)
              </LinkButton>
            )}
            <LinkButton variant="secondary" to={`/ecole/paie/${slip.periodId}`} icon="arrow-left">
              Paie du mois
            </LinkButton>
          </>
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      {slip.warnings.map((warning) => (
        <Notice key={warning} tone="info">
          {warning}
        </Notice>
      ))}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <PayslipView slip={slip} />
        <div className="flex flex-col gap-5">
          <Section title="Informations">
            <dl className="tnum grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
              {(
                [
                  ['Référence', slip.reference],
                  ['Fonction', slip.jobTitle],
                  ['Contrat', `${slip.contractType}, ${slip.contractReference}`],
                  ['Type de paie', slip.payMode],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-neutral-700">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </Section>
          {draft && <AdjustmentsPanel adjustments={slip.adjustments} />}
        </div>
      </div>
    </>
  );
}
