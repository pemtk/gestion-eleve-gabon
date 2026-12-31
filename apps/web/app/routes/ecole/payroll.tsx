import {
  todayIso,
  type PayItem,
  type PayrollPeriod,
  type PayrollSettings,
  type PaymentSettings,
  type SalaryPayment,
  type SchoolAccess,
  type StaffStructure,
} from '@sge/shared';
import { Form, useNavigation } from 'react-router';
import { PageHeader } from '~/components/blocks';
import { payItemBody } from '~/components/payroll/form-data';
import { PaymentsJournal } from '~/components/payments/PaymentsJournal';
import { PayItemsTab } from '~/components/payroll/PayItemsTab';
import { PeriodsTable } from '~/components/payroll/PeriodsTable';
import { ActionNotice, Button, Field, Input, Section, Tabs } from '~/components/ui';
import { redirect, run, spaceApi } from '~/lib/api.server';
import { monthParam, str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/payroll';

/** Paie : mois préparés et rubriques de l'école. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const month = todayIso().slice(0, 7);
  const params = new URL(request.url).searchParams;
  const none = { month, periods: null, rules: null, journal: null };
  if (params.get('tab') === 'versements') {
    const shown = monthParam(params.get('mois'), todayIso());
    const payments = await api.get<SalaryPayment[]>(`/school/salary-payments?month=${shown}`);
    return { ...none, journal: { month: shown, payments } };
  }
  if (params.get('tab') !== 'rubriques')
    return {
      ...none,
      periods: await api.get<PayrollPeriod[]>('/school/payroll-periods'),
    };
  const access = await api.get<SchoolAccess>('/school/access');
  const cashier = access.permissions.includes('payments.write');
  const [items, settings, structure, payments] = await Promise.all([
    api.get<PayItem[]>('/school/pay-items'),
    api.get<PayrollSettings>('/school/payroll-settings'),
    api.get<StaffStructure>('/school/staff-structure'),
    cashier ? api.get<PaymentSettings>('/school/payment-settings') : null,
  ]);
  return { ...none, rules: { items, settings, payments, people: structure.managers } };
}

const lines = (fd: FormData, key: string) =>
  str(fd, key)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const id = str(fd, 'id');
  const item = `/school/pay-items/${encodeURIComponent(id)}`;
  switch (str(fd, 'intent')) {
    case 'create':
      return run(async () => {
        const created = await api.post<{ id: string }>('/school/payroll-periods', {
          month: str(fd, 'month'),
        });
        throw redirect(`/ecole/paie/${created.id}`);
      }, '');
    case 'item':
      return run(
        () =>
          id ? api.put(item, payItemBody(fd)) : api.post('/school/pay-items', payItemBody(fd)),
        'Rubrique enregistrée. Recalculez les paies en brouillon pour l’appliquer.',
      );
    case 'removeItem':
      return run(() => api.del(item), 'Rubrique supprimée.');
    case 'paymentSettings':
      return run(
        () =>
          api.put('/school/payment-settings', {
            methods: lines(fd, 'methods'),
            accounts: lines(fd, 'accounts'),
          }),
        'Modes de paiement enregistrés.',
      );
    case 'settings':
      return run(
        () =>
          api.put('/school/payroll-settings', {
            dayDivisor: Number(str(fd, 'dayDivisor')) || null,
          }),
        'Réglage enregistré. Recalculez les paies en brouillon pour l’appliquer.',
      );
  }
  return null;
}

export default function Payroll({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const busy = useNavigation().state !== 'idle';
  return (
    <>
      <PageHeader kicker={`Personnel · ${school}`} title="Paie" />
      <Tabs
        items={[
          { to: '/ecole/paie', label: 'Mois', active: !!d.periods },
          { to: '/ecole/paie?tab=versements', label: 'Versements', active: !!d.journal },
          { to: '/ecole/paie?tab=rubriques', label: 'Réglages', active: !!d.rules },
        ]}
      />
      <ActionNotice result={actionData ?? undefined} />
      {d.periods && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2.6fr)_minmax(0,1fr)]">
          <PeriodsTable periods={d.periods} />
          <Section title="Préparer un mois">
            <Form method="post" className="flex flex-col gap-3">
              <input type="hidden" name="intent" value="create" />
              <Field
                label="Mois"
                hint="Les contrats signés, les heures validées et les absences sont repris."
              >
                <Input type="month" name="month" required defaultValue={d.month} max={d.month} />
              </Field>
              <Button type="submit" icon="plus" disabled={busy}>
                Préparer la paie
              </Button>
            </Form>
          </Section>
        </div>
      )}
      {d.journal && <PaymentsJournal {...d.journal} max={d.month} />}
      {d.rules && <PayItemsTab {...d.rules} />}
    </>
  );
}
