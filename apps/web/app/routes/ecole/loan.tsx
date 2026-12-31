import { Link } from 'react-router';
import {
  formatMoney,
  monthLabel,
  plural,
  todayIso,
  type LoanDetail,
  type PaymentSettings,
} from '@sge/shared';
import { KpiGrid, PageHeader } from '~/components/blocks';
import { LoanFollowUp } from '~/components/loans/LoanFollowUp';
import { LoanSteps } from '~/components/loans/LoanSteps';
import { paymentBody, paymentText } from '~/components/payments/payment-text';
import { amount } from '~/components/staff/form-data';
import { ActionNotice, LinkButton, Section } from '~/components/ui';
import { ApiError, run, spaceApi } from '~/lib/api.server';
import { dayLabel } from '~/lib/date';
import { flag, str } from '~/lib/form';
import type { Route } from './+types/loan';

const pathOf = (id: string) => `/school/loans/${encodeURIComponent(id)}`;

/** Une avance ou un prêt : conditions, étape suivante, remboursements et échéancier. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  try {
    const [loan, settings] = await Promise.all([
      api.get<LoanDetail>(pathOf(params.loanId)),
      api.get<PaymentSettings>('/school/payment-settings'),
    ]);
    return { loan, settings, today: todayIso() };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new Response('Avance ou prêt introuvable.', { status: 404 });
    throw e;
  }
}

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const path = pathOf(params.loanId);
  const reason = { reason: str(fd, 'reason') };
  switch (str(fd, 'intent')) {
    case 'approve':
      return run(
        () =>
          api.post(`${path}/approve`, {
            amount: amount(fd, 'amount') ?? '',
            rate: amount(fd, 'rate') ?? '0',
            months: Number(str(fd, 'months')),
            startMonth: str(fd, 'startMonth'),
          }),
        'Accordé. L’argent reste à verser.',
      );
    case 'refuse':
      return run(() => api.post(`${path}/refuse`, reason), 'Demande refusée.');
    case 'cancel':
      return run(() => api.post(`${path}/cancel`, reason), 'Opération annulée.');
    case 'disburse':
      return run(
        () => api.post(`${path}/disburse`, paymentBody(fd)),
        'Versement enregistré. Les retenues se feront sur la paie ; recalculez celle en brouillon.',
      );
    case 'repay':
      return run(
        () =>
          api.post(`${path}/repayments`, {
            ...paymentBody(fd),
            amount: amount(fd, 'amount') ?? '',
          }),
        'Remboursement enregistré.',
      );
    case 'cancelRepayment':
      return run(
        () =>
          api.post(`/school/loan-repayments/${encodeURIComponent(str(fd, 'id'))}/cancel`, reason),
        'Remboursement annulé.',
      );
    case 'defer':
      return run(
        () =>
          api.post(`${path}/defer`, { month: str(fd, 'month'), deferred: flag(fd, 'deferred') }),
        'Échéancier modifié. Recalculez la paie de ce mois si elle est déjà préparée.',
      );
  }
  return null;
}

export default function Loan({ loaderData: d, actionData }: Route.ComponentProps) {
  const { loan } = d;
  const figure = (value: string) => formatMoney(value, '').trim();
  const facts = [
    ['Motif', loan.reason],
    ['Durée', `${plural(loan.months, 'mensualité')}, dès ${monthLabel(loan.startMonth)}`],
    ['Intérêt total', `${Number(loan.rate).toLocaleString('fr-FR')} %`],
    ['Demandé le', [dayLabel(loan.requestedAt), loan.requestedBy].filter(Boolean).join(', ')],
    ['Décision', [loan.decidedBy, loan.decisionNote].filter(Boolean).join(' : ')],
    ['Versement', loan.disbursement ? paymentText(loan.disbursement) : ''],
  ].filter(([, value]) => value);
  return (
    <>
      <PageHeader
        kicker={`${loan.kind} · ${loan.status}`}
        title={loan.staffName}
        action={
          <LinkButton variant="secondary" to="/ecole/avances" icon="arrow-left">
            Avances et prêts
          </LinkButton>
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      <KpiGrid
        kpis={[
          {
            icon: 'hand-coins',
            label: 'Montant',
            value: figure(loan.amount),
            unit: '',
            sub: 'FCFA',
          },
          {
            icon: 'calendar-days',
            label: 'Mensualité',
            value: figure(loan.monthly),
            unit: '',
            sub: 'FCFA retenus par paie',
          },
          {
            icon: 'circle-check',
            label: 'Remboursé',
            value: figure(loan.repaid),
            unit: '',
            sub: 'FCFA',
          },
          {
            icon: 'wallet',
            label: 'Reste dû',
            value: loan.disbursement ? figure(loan.remaining) : '—',
            unit: '',
            sub: loan.disbursement ? 'FCFA' : 'argent non versé',
          },
        ]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <Section title="Conditions">
            <dl className="tnum grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-[14px]">
              {facts.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-neutral-700">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <Link to={`/ecole/personnel/${loan.staffId}`} className="mt-4 inline-block text-[14px]">
              Voir le dossier
            </Link>
          </Section>
          <LoanFollowUp loan={loan} />
        </div>
        <div className="flex flex-col gap-5">
          <LoanSteps loan={loan} settings={d.settings} today={d.today} />
        </div>
      </div>
    </>
  );
}
