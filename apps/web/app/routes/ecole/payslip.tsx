import {
  monthLabel,
  todayIso,
  type PaymentSettings,
  type Payslip,
  type SchoolAccess,
} from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { PaymentsPanel } from '~/components/payments/PaymentsPanel';
import { paymentBody } from '~/components/payments/payment-text';
import { amount } from '~/components/staff/form-data';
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
    const [slip, access] = await Promise.all([
      api.get<Payslip>(`/school/payslips/${encodeURIComponent(params.slipId)}`),
      api.get<SchoolAccess>('/school/access'),
    ]);
    const payable = slip.status === 'Clôturée' && access.permissions.includes('payments.write');
    const settings = payable ? await api.get<PaymentSettings>('/school/payment-settings') : null;
    return { slip, settings, today: todayIso() };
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
    case 'pay':
      return run(async () => {
        const fileId = await api.uploadIfAny(fd, 'file', 'staff');
        await api.post(`/school/payslips/${encodeURIComponent(params.slipId)}/payments`, {
          ...paymentBody(fd),
          amount: amount(fd, 'amount') ?? '',
          fileId: fileId ?? null,
        });
      }, 'Paiement enregistré.');
    case 'cancelPayment':
      return run(
        () =>
          api.post(`/school/salary-payments/${encodeURIComponent(str(fd, 'id'))}/cancel`, {
            reason: str(fd, 'reason'),
          }),
        'Paiement annulé.',
      );
    case 'removeAdjustment':
      return run(
        () => api.del(`/school/pay-adjustments/${encodeURIComponent(str(fd, 'id'))}`),
        'Élément retiré, paie recalculée.',
      );
  }
  return null;
}

export default function PayslipPage({
  loaderData: { slip, settings, today },
  actionData,
}: Route.ComponentProps) {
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
          {(slip.status === 'Clôturée' || slip.payments.length > 0) && (
            <PaymentsPanel slip={slip} settings={settings} today={today} />
          )}
          {draft && <AdjustmentsPanel adjustments={slip.adjustments} />}
        </div>
      </div>
    </>
  );
}
