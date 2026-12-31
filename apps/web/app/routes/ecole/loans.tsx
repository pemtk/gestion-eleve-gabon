import { redirect } from 'react-router';
import {
  formatMoney,
  plural,
  sumMoney,
  todayIso,
  type LoanSummary,
  type StaffStructure,
} from '@sge/shared';
import { KpiGrid, PageHeader } from '~/components/blocks';
import { LoanRequestForm } from '~/components/loans/LoanRequestForm';
import { LoansTable } from '~/components/loans/LoansTable';
import { amount } from '~/components/staff/form-data';
import { ActionNotice, Tabs } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/loans';

/** Avances et prêts au personnel : demandes, sommes en cours et historique. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const [loans, structure] = await Promise.all([
    api.get<LoanSummary[]>('/school/loans'),
    api.get<StaffStructure>('/school/staff-structure'),
  ]);
  const ended = new URL(request.url).searchParams.get('etat') === 'termines';
  return { loans, ended, people: structure.managers, month: todayIso().slice(0, 7) };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  return run(async () => {
    const { id } = await api.post<{ id: string }>('/school/loans', {
      staffId: str(fd, 'staffId'),
      kind: str(fd, 'kind'),
      reason: str(fd, 'reason'),
      amount: amount(fd, 'amount') ?? '',
      months: Number(str(fd, 'months')),
      startMonth: str(fd, 'startMonth'),
    });
    throw redirect(`/ecole/avances/${id}`);
  }, '');
}

const CURRENT = ['Demandé', 'Accordé', 'Versé'];

export default function Loans({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const count = (status: string) => d.loans.filter((loan) => loan.status === status).length;
  const lent = d.loans.filter((loan) => loan.status === 'Versé');
  return (
    <>
      <PageHeader kicker={`Personnel · ${school}`} title="Avances et prêts" />
      <ActionNotice result={actionData ?? undefined} />
      <KpiGrid
        kpis={[
          {
            icon: 'hand-coins',
            label: 'Reste à rembourser',
            value: formatMoney(sumMoney(lent.map((loan) => loan.remaining)), '').trim(),
            unit: '',
            sub: `FCFA, ${plural(lent.length, 'opération')} en cours`,
          },
          {
            icon: 'clock',
            label: 'À décider',
            value: String(count('Demandé')),
            unit: '',
            sub: 'en attente d’accord',
          },
          {
            icon: 'wallet',
            label: 'À verser',
            value: String(count('Accordé')),
            unit: '',
            sub: 'accordé, argent non remis',
          },
        ]}
      />
      <Tabs
        items={[
          { to: '/ecole/avances', label: 'En cours', active: !d.ended },
          { to: '/ecole/avances?etat=termines', label: 'Terminés', active: d.ended },
        ]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
        <LoansTable loans={d.loans.filter((loan) => CURRENT.includes(loan.status) !== d.ended)} />
        {!d.ended && <LoanRequestForm people={d.people} month={d.month} />}
      </div>
    </>
  );
}
