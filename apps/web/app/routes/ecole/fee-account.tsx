import {
  formatMoney,
  toCents,
  todayIso,
  type FeeStatement,
  type PaymentSettings,
  type SchoolAccess,
} from '@sge/shared';
import { KpiGrid, PageHeader } from '~/components/blocks';
import { ChargesSection } from '~/components/fees/ChargesSection';
import { CollectSection } from '~/components/fees/CollectSection';
import { paymentBody } from '~/components/payments/payment-text';
import { amount } from '~/components/staff/form-data';
import { ActionNotice, LinkButton } from '~/components/ui';
import { ApiError, run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/fee-account';

const pathOf = (id: string) => `/school/fee-accounts/${encodeURIComponent(id)}`;

export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  try {
    const [access, statement, settings] = await Promise.all([
      api.get<SchoolAccess>('/school/access'),
      api.get<FeeStatement>(pathOf(params.studentId)),
      api.get<PaymentSettings>('/school/payment-settings'),
    ]);
    return {
      editable: access.permissions.includes('fees.manage'),
      statement,
      settings,
      today: todayIso(),
    };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new Response('Élève introuvable.', { status: 404 });
    throw e;
  }
}

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const path = pathOf(params.studentId);
  switch (str(fd, 'intent')) {
    case 'pay':
      return run(
        () =>
          api.post<{ receipt: string }>(`${path}/payments`, {
            ...paymentBody(fd),
            amount: amount(fd, 'amount') ?? '',
            payer: str(fd, 'payer'),
          }),
        ({ receipt }) => `Versement enregistré. Le reçu ${receipt} est prêt à imprimer.`,
      );
    case 'discount':
      return run(
        () =>
          api.put(`${path}/discount`, {
            feeId: str(fd, 'feeId'),
            amount: amount(fd, 'amount') ?? '0',
            reason: str(fd, 'reason'),
          }),
        'Réduction enregistrée.',
      );
    case 'cancelPayment':
      return run(
        () =>
          api.post(`/school/fee-payments/${encodeURIComponent(str(fd, 'id'))}/cancel`, {
            reason: str(fd, 'reason'),
          }),
        'Encaissement annulé : la somme est de nouveau due.',
      );
  }
  return null;
}

/** Compte de scolarité d'un élève : frais, réductions, versements et reçus. */
export default function FeeAccount({
  loaderData: { statement, settings, today, editable },
  actionData,
}: Route.ComponentProps) {
  const { student, balance, lines } = statement;
  const figure = (value: string) => formatMoney(value, '').trim();
  const credit = toCents(balance.credit) > 0n;
  return (
    <>
      <PageHeader
        kicker={`Scolarité · ${student.className} · ${student.number}`}
        title={student.name}
        action={
          <LinkButton variant="secondary" to="/ecole/scolarite" icon="arrow-left">
            Tous les comptes
          </LinkButton>
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      <KpiGrid
        kpis={[
          {
            icon: 'wallet',
            label: credit ? 'Trop versé' : 'Reste à payer',
            value: figure(credit ? balance.credit : balance.left),
            unit: '',
            sub: 'FCFA',
          },
          {
            icon: 'circle-alert',
            label: 'En retard',
            value: figure(balance.overdue),
            unit: '',
            sub: 'FCFA',
          },
          {
            icon: 'hand-coins',
            label: 'Payé',
            value: figure(balance.paid),
            unit: '',
            sub: 'FCFA',
          },
          {
            icon: 'file-text',
            label: 'Total dû',
            value: figure(balance.due),
            unit: '',
            sub: 'FCFA, réductions déduites',
          },
        ]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ChargesSection lines={lines} editable={editable} />
        <div className="flex flex-col gap-5">
          <CollectSection
            statement={statement}
            settings={settings}
            today={today}
            editable={editable}
          />
        </div>
      </div>
    </>
  );
}
