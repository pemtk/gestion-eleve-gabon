import { daysLabel, type LeaveSettings, type MemberLeaves } from '@sge/shared';
import { EmptyState, KpiGrid } from '~/components/blocks';
import { Section } from '~/components/ui';
import { dayLabel } from '~/lib/date';
import { CreditForm } from './CreditForm';
import { LeaveCard } from './LeaveCard';
import { LeaveForm } from './LeaveForm';

const number = (days: number) => String(days).replace('.', ',');

/** Congés d'une personne : solde, demandes et mouvements. */
export function MemberLeavesTab({
  data: { balance, credits, leaves },
  settings,
  editable,
  canCredit,
}: {
  data: MemberLeaves;
  settings: LeaveSettings;
  editable: boolean;
  canCredit: boolean;
}) {
  return (
    <>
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
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {!leaves.length && <EmptyState icon="calendar" title="Aucun congé enregistré" />}
          {leaves.map((leave) => (
            <LeaveCard
              key={leave.id}
              leave={leave}
              reviewRequired={settings.reviewRequired}
              showName={false}
            />
          ))}
          {credits.length > 0 && (
            <Section title="Mouvements du solde">
              <ul>
                {credits.map((credit) => (
                  <li
                    key={credit.id}
                    className="tnum border-b border-divider py-2.5 text-[14px] last:border-b-0"
                  >
                    {credit.kind} : {credit.days > 0 && '+'}
                    {daysLabel(credit.days)}
                    <span className="block text-[12px] text-neutral-600">
                      {[dayLabel(credit.at), credit.author, credit.note]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        {editable && (
          <div className="flex flex-col gap-5">
            <LeaveForm key={`l${leaves.length}`} settings={settings} />
            {canCredit && <CreditForm key={`c${credits.length}`} />}
          </div>
        )}
      </div>
    </>
  );
}
