import { daysLabel, type LeaveBalance } from '@sge/shared';
import { KpiGrid } from '~/components/blocks';

const number = (days: number) => String(days).replace('.', ',');

/** Solde de congés d'une personne et ce qui le compose. */
export function LeaveBalanceKpis({ balance }: { balance: LeaveBalance }) {
  return (
    <KpiGrid
      kpis={[
        {
          icon: 'calendar-check',
          label: 'Solde restant',
          value: number(balance.remaining),
          unit: '',
          sub: 'jours',
        },
        {
          icon: 'calendar',
          label: 'Solde initial',
          value: number(balance.initial),
          unit: '',
          sub: 'jours repris',
        },
        {
          icon: 'plus',
          label: 'Droits acquis',
          value: number(balance.acquired),
          unit: '',
          sub: balance.adjusted
            ? `régularisations : ${daysLabel(balance.adjusted)}`
            : 'jours ajoutés par l’école',
        },
        {
          icon: 'calendar-off',
          label: 'Jours pris',
          value: number(balance.taken),
          unit: '',
          sub: 'retirés du solde',
        },
      ]}
    />
  );
}
