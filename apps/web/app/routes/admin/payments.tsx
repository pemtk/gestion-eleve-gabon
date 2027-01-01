import { formatInt, type Organization, type SubscriptionPayment } from '@sge/shared';
import { PaymentForm } from '~/components/admin/PaymentForm';
import { Cell, DataGrid, PageHeader } from '~/components/blocks';
import {
  ActionNotice,
  DialogForm,
  Field,
  Input,
  LinkButton,
  Notice,
  Section,
} from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { dateLabel } from '~/lib/date';
import { str } from '~/lib/form';
import type { Route } from './+types/payments';

type Subscription = Organization & {
  period: 'mensuelle' | 'annuelle';
  active: boolean;
  trial: boolean;
  endsOn: string | null;
  suspended: boolean;
};

export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'admin');
  const [{ organization, payments }, { rows }] = await Promise.all([
    api.get<{ organization: string; payments: SubscriptionPayment[] }>(
      `/admin/subscriptions/${encodeURIComponent(params.orgId)}/payments`,
    ),
    api.get<{ rows: Subscription[] }>('/admin/subscriptions'),
  ]);
  return {
    organization,
    payments,
    subscription: rows.find((row) => row.id === params.orgId)!,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'admin');
  const fd = await request.formData();
  const path = `/admin/subscriptions/${encodeURIComponent(params.orgId)}`;
  switch (str(fd, 'intent')) {
    case 'pay':
      return run(
        () =>
          api.post(`${path}/payments`, {
            amount: Number(str(fd, 'amount').replace(/\s/g, '')),
            method: str(fd, 'method'),
            reference: str(fd, 'reference'),
            paidOn: str(fd, 'paidOn'),
            coversFrom: str(fd, 'coversFrom'),
            coversTo: str(fd, 'coversTo'),
          }),
        'Paiement enregistré : l’abonnement est actif jusqu’à la fin de la période.',
      );
    case 'unpay':
      return run(() => api.del(`${path}/payments/${str(fd, 'id')}`), 'Paiement retiré.');
    case 'extend':
      return run(
        () =>
          api.put(path, {
            plan: str(fd, 'plan'),
            period: str(fd, 'period'),
            active: true,
            endsOn: str(fd, 'endsOn'),
          }),
        'Essai prolongé.',
      );
  }
  return null;
}

/** Paiements d'abonnement d'une organisation, reçus hors de la plateforme, et prolongation de l'essai. */
export default function Payments({
  loaderData: { organization, payments, subscription: s },
  actionData,
}: Route.ComponentProps) {
  return (
    <>
      <PageHeader
        kicker="Abonnements › Paiements"
        title={organization}
        action={
          <LinkButton variant="secondary" to="/admin/abonnements" icon="arrow-left">
            Retour aux abonnements
          </LinkButton>
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      {s.suspended && (
        <Notice tone="info">
          Cette organisation est en consultation seule : enregistrez un paiement
          {s.trial ? ' ou prolongez l’essai' : ''} pour la rouvrir.
        </Notice>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="flex flex-col gap-5">
          <Section title="Situation">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[14px]">
              <span>Formule {s.plan}</span>
              <Cell>{s.status}</Cell>
              <span className="tnum">Jusqu’au {dateLabel(s.endsOn)}</span>
              {s.trial && (
                <DialogForm
                  label="Prolonger l’essai"
                  icon="calendar-days"
                  title="Prolonger l’essai"
                  submit="Prolonger"
                  fields={{ intent: 'extend', plan: s.plan, period: s.period }}
                >
                  <Field label="Nouvelle fin de l’essai">
                    <Input
                      name="endsOn"
                      type="date"
                      defaultValue={s.endsOn ?? undefined}
                      className="tnum"
                      required
                    />
                  </Field>
                </DialogForm>
              )}
            </div>
          </Section>
          <PaymentForm key={payments.length} subscription={s} />
        </div>
        <DataGrid
          title="Paiements reçus"
          columns="1fr 1fr 1fr 1.6fr .8fr"
          head={['Reçu le', 'Montant', 'Moyen', 'Période couverte', '']}
          empty="Aucun paiement enregistré."
          rows={payments.map((payment) => [
            dateLabel(payment.paidOn),
            `${formatInt(payment.amount)} FCFA`,
            <span key="m">
              {payment.method}
              {payment.reference && (
                <span className="block text-[12px] text-neutral-600">{payment.reference}</span>
              )}
            </span>,
            `${dateLabel(payment.coversFrom)} au ${dateLabel(payment.coversTo)}`,
            <DialogForm
              key="d"
              variant="ghost"
              label="Retirer"
              title="Retirer ce paiement ?"
              submit="Retirer"
              fields={{ intent: 'unpay', id: payment.id }}
            >
              <p className="text-[13.5px] text-neutral-700">
                À utiliser pour une erreur de saisie : l’échéance revient à celle des paiements
                restants.
              </p>
            </DialogForm>,
          ])}
        />
      </div>
    </>
  );
}
