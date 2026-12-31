import { monthLabel, type Payslip } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { PaymentsPanel } from '~/components/payments/PaymentsPanel';
import { PayslipView } from '~/components/payroll/PayslipView';
import { LinkButton } from '~/components/ui';
import { ApiError, spaceApi } from '~/lib/api.server';
import { fileSpaceOf } from '~/lib/my-file';
import type { Route } from './+types/payslip';

/** Un de ses bulletins définitifs, avec les versements reçus et le PDF. */
export async function loader({ request, url, params }: Route.LoaderArgs) {
  const { space, home } = fileSpaceOf(url.pathname);
  const api = await spaceApi(request, space);
  try {
    const slip = await api.get<Payslip>(`/me/staff/payslips/${encodeURIComponent(params.slipId)}`);
    return { slip, home };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new Response('Bulletin introuvable.', { status: 404 });
    throw e;
  }
}

export default function MyPayslip({ loaderData: { slip, home } }: Route.ComponentProps) {
  return (
    <>
      <PageHeader
        kicker={`Mon bulletin · ${slip.reference}`}
        title={monthLabel(slip.month).replace(/^./, (letter) => letter.toUpperCase())}
        action={
          <>
            <LinkButton to={`/mon-bulletin/${slip.id}`} reloadDocument icon="download">
              Télécharger (PDF)
            </LinkButton>
            <LinkButton variant="secondary" to={`${home}?tab=paie`} icon="arrow-left">
              Mes bulletins
            </LinkButton>
          </>
        }
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <PayslipView slip={slip} />
        <PaymentsPanel slip={slip} settings={null} today="" />
      </div>
    </>
  );
}
