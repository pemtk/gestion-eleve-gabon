import { Link } from 'react-router';
import {
  formatMoney,
  fromCents,
  monthLabel,
  plural,
  toCents,
  todayIso,
  type PaymentSettings,
  type PayrollPeriodDetail,
  type SchoolAccess,
} from '@sge/shared';
import { KpiGrid, PageHeader } from '~/components/blocks';
import { GroupPayment } from '~/components/payments/GroupPayment';
import { paymentBody } from '~/components/payments/payment-text';
import { PayslipsTable, SalariesTable } from '~/components/payroll/PayslipsTable';
import { PeriodActions } from '~/components/payroll/PeriodActions';
import { ActionNotice, LinkButton, Notice, Section } from '~/components/ui';
import { ApiError, run, spaceApi } from '~/lib/api.server';
import { dayLabel } from '~/lib/date';
import { str } from '~/lib/form';
import type { Route } from './+types/payroll-period';

const pathOf = (id: string) => `/school/payroll-periods/${encodeURIComponent(id)}`;

/** Paie d'un mois : montants, points à vérifier et étapes. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  try {
    const [period, access] = await Promise.all([
      api.get<PayrollPeriodDetail>(pathOf(params.periodId)),
      api.get<SchoolAccess>('/school/access'),
    ]);
    const payable = period.status === 'Clôturée' && access.permissions.includes('payments.write');
    const settings = payable ? await api.get<PaymentSettings>('/school/payment-settings') : null;
    return { period, settings, today: todayIso() };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new Response('Paie introuvable.', { status: 404 });
    throw e;
  }
}

const STEPS: Record<string, string> = {
  calculate: 'Paie recalculée.',
  validate: 'Paie validée : les montants sont figés.',
  unvalidate: 'Paie revenue au brouillon.',
  close: 'Paie clôturée : les bulletins sont disponibles.',
  reopen: 'Paie rouverte : les bulletins précédents sont conservés.',
};

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const intent = str(fd, 'intent');
  if (intent === 'payGroup')
    return run(
      () =>
        api.post<{ count: number; amount: string }>(`${pathOf(params.periodId)}/payments`, {
          ...paymentBody(fd),
          slipIds: fd.getAll('slipIds').map(String),
        }),
      ({ count, amount }) =>
        `${plural(count, 'salaire payé', 'salaires payés')} : ${formatMoney(amount)}.`,
    );
  const message = STEPS[intent];
  if (!message) return null;
  const body = intent === 'reopen' ? { reason: str(fd, 'reason') } : undefined;
  return run(() => api.post(`${pathOf(params.periodId)}/${intent}`, body), message);
}

export default function PayrollPeriodPage({
  loaderData: { period, settings, today },
  actionData,
}: Route.ComponentProps) {
  const closed = period.status === 'Clôturée';
  const toCheck = period.rows.filter((row) => row.warnings.length).length;
  return (
    <>
      <PageHeader
        kicker={`Paie · ${period.status}`}
        title={monthLabel(period.month).replace(/^./, (letter) => letter.toUpperCase())}
        action={
          <LinkButton variant="secondary" to="/ecole/paie" icon="arrow-left">
            Tous les mois
          </LinkButton>
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      <KpiGrid
        kpis={[
          {
            icon: 'wallet',
            label: 'Net à payer',
            value: formatMoney(period.net, '').trim(),
            unit: '',
            sub: `FCFA, ${plural(period.payslips, 'bulletin')}`,
          },
          {
            icon: 'file-text',
            label: 'Brut',
            value: formatMoney(period.gross, '').trim(),
            unit: '',
            sub: 'FCFA',
          },
          {
            icon: 'building-2',
            label: 'Part employeur',
            value: formatMoney(period.employer, '').trim(),
            unit: '',
            sub: 'FCFA de cotisations',
          },
          closed
            ? {
                icon: 'hand-coins',
                label: 'Reste à payer',
                value: formatMoney(
                  fromCents(toCents(period.net) - toCents(period.paid)),
                  '',
                ).trim(),
                unit: '',
                sub: `déjà versé : ${formatMoney(period.paid)}`,
              }
            : {
                icon: 'circle-alert',
                label: 'À vérifier',
                value: String(toCheck),
                unit: '',
                sub: toCheck > 1 ? 'bulletins signalés' : 'bulletin signalé',
              },
        ]}
      />
      <PeriodActions period={period}>
        {settings && <GroupPayment rows={period.rows} settings={settings} today={today} />}
      </PeriodActions>
      {period.withoutContract.length > 0 && (
        <Notice tone="info">
          Sans contrat signé sur ce mois, donc sans bulletin :{' '}
          {period.withoutContract.map((person, index) => (
            <span key={person.id}>
              {index > 0 && ', '}
              <Link to={`/ecole/personnel/${person.id}?tab=contrats`}>{person.name}</Link>
            </span>
          ))}
        </Notice>
      )}
      {closed ? <SalariesTable rows={period.rows} /> : <PayslipsTable rows={period.rows} />}
      {period.revisions.length > 0 && (
        <Section title="Réouvertures">
          <ul>
            {period.revisions.map((revision) => (
              <li
                key={revision.at}
                className="tnum border-b border-divider py-2.5 text-[14px] last:border-b-0"
              >
                {revision.reason}
                <span className="block text-[12.5px] text-neutral-600">
                  {[
                    dayLabel(revision.at),
                    revision.author,
                    `net clôturé avant correction : ${formatMoney(revision.net)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
