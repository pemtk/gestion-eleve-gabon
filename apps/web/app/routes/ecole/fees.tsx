import {
  formatMoney,
  plural,
  sumMoney,
  toCents,
  todayIso,
  type Fee,
  type FeeAccountRow,
  type FeePayment,
  type SchoolAccess,
} from '@sge/shared';
import { KpiGrid, PageHeader } from '~/components/blocks';
import { FeeAccountsTab } from '~/components/fees/FeeAccountsTab';
import { FeeJournalTab } from '~/components/fees/FeeJournalTab';
import { FeesTab } from '~/components/fees/FeesTab';
import { amount } from '~/components/staff/form-data';
import { ActionNotice, Tabs } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/fees';

const TABS = {
  comptes: 'Comptes des élèves',
  encaissements: 'Encaissements',
  tarifs: 'Tarifs',
} as const;

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const params = new URL(request.url).searchParams;
  const tab = (params.get('tab') ?? 'comptes') as keyof typeof TABS;
  const thisMonth = todayIso().slice(0, 7);
  const month = params.get('mois') ?? thisMonth;
  const [access, accounts, tariffs, journal] = await Promise.all([
    api.get<SchoolAccess>('/school/access'),
    api.get<FeeAccountRow[]>('/school/fee-accounts'),
    api.get<{ year: string; fees: Fee[]; classes: { id: string; name: string }[] }>('/school/fees'),
    tab === 'encaissements'
      ? api.get<FeePayment[]>(`/school/fee-payments?month=${encodeURIComponent(month)}`)
      : [],
  ]);
  return {
    tab: tab in TABS ? tab : ('comptes' as const),
    editable: access.permissions.includes('fees.manage'),
    accounts,
    tariffs,
    journal,
    month,
    thisMonth,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const id = encodeURIComponent(str(fd, 'id'));
  switch (str(fd, 'intent')) {
    case 'saveFee': {
      const body = {
        label: str(fd, 'label'),
        amount: amount(fd, 'amount') ?? '',
        dueOn: str(fd, 'dueOn'),
        classIds: fd.getAll('classIds').map(String),
      };
      return run(
        () => (id ? api.put(`/school/fees/${id}`, body) : api.post('/school/fees', body)),
        'Tarif enregistré : les comptes des élèves sont à jour.',
      );
    }
    case 'deleteFee':
      return run(() => api.del(`/school/fees/${id}`), 'Tarif supprimé.');
    case 'remind':
      return run(
        () =>
          api.post<{ reminded: number; unreachable: number }>('/school/fee-reminders', {
            studentIds: fd.getAll('studentIds').map(String),
          }),
        ({ reminded, unreachable }) =>
          [
            reminded
              ? `Parents prévenus dans l’application pour ${plural(reminded, 'élève')}.`
              : 'Aucun parent prévenu.',
            unreachable
              ? `${plural(unreachable, 'élève n’a', 'élèves n’ont')} aucun parent dans l’application : appelez la personne à joindre.`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
      );
  }
  return null;
}

/** Frais de scolarité de l'école : soldes et retards, encaissements du mois, tarifs de l'année. */
export default function Fees({ loaderData: d, actionData }: Route.ComponentProps) {
  const total = (pick: (row: FeeAccountRow) => string) =>
    formatMoney(sumMoney(d.accounts.map(pick)), '').trim();
  const late = d.accounts.filter((row) => toCents(row.overdue) > 0n).length;
  return (
    <>
      <PageHeader kicker="Scolarité" title="Frais de scolarité" />
      <ActionNotice result={actionData ?? undefined} />
      <KpiGrid
        kpis={[
          {
            icon: 'circle-alert',
            label: 'En retard',
            value: total((row) => row.overdue),
            unit: '',
            sub: `FCFA, ${plural(late, 'élève')}`,
          },
          {
            icon: 'wallet',
            label: 'Reste à payer',
            value: total((row) => row.left),
            unit: '',
            sub: 'FCFA, échéances à venir comprises',
          },
          {
            icon: 'hand-coins',
            label: 'Encaissé',
            value: total((row) => row.paid),
            unit: '',
            sub: 'FCFA',
          },
          {
            icon: 'file-text',
            label: 'Total dû',
            value: total((row) => row.due),
            unit: '',
            sub: 'FCFA, réductions déduites',
          },
        ]}
      />
      <Tabs
        items={Object.entries(TABS).map(([key, label]) => ({
          to: `/ecole/scolarite?tab=${key}`,
          label,
          active: d.tab === key,
        }))}
      />
      {d.tab === 'comptes' && <FeeAccountsTab rows={d.accounts} />}
      {d.tab === 'encaissements' && (
        <FeeJournalTab payments={d.journal} month={d.month} max={d.thisMonth} />
      )}
      {d.tab === 'tarifs' && <FeesTab {...d.tariffs} editable={d.editable} />}
    </>
  );
}
