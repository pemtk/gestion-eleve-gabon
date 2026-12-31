import { Link } from 'react-router';
import { formatMoney, monthLabel, plural, type PayrollPeriodDetail } from '@sge/shared';
import { KpiGrid, PageHeader } from '~/components/blocks';
import { PayslipsTable } from '~/components/payroll/PayslipsTable';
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
    return { period: await api.get<PayrollPeriodDetail>(pathOf(params.periodId)) };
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
  const message = STEPS[intent];
  if (!message) return null;
  const body = intent === 'reopen' ? { reason: str(fd, 'reason') } : undefined;
  return run(() => api.post(`${pathOf(params.periodId)}/${intent}`, body), message);
}

export default function PayrollPeriodPage({
  loaderData: { period },
  actionData,
}: Route.ComponentProps) {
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
          {
            icon: 'circle-alert',
            label: 'À vérifier',
            value: String(toCheck),
            unit: '',
            sub: toCheck > 1 ? 'bulletins signalés' : 'bulletin signalé',
          },
        ]}
      />
      <PeriodActions period={period} />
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
      <PayslipsTable rows={period.rows} />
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
