import { PAY_LINE_GROUPS, formatMoney, payLineDetail, sumMoney, type Payslip } from '@sge/shared';
import { Section } from '~/components/ui';
import { PayBreakdown } from './PayBreakdown';

/** Contenu d'un bulletin : le net d'abord, puis le chemin du brut au net, puis le détail par groupe. */
export function PayslipView({ slip }: { slip: Payslip }) {
  return (
    <Section>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 rounded-lg border border-accent-300 bg-accent-100 px-5 py-4 text-accent-800">
        <span className="text-[15px]">Net à payer</span>
        <strong className="tnum font-heading text-[34px] leading-tight font-semibold">
          {formatMoney(slip.net)}
        </strong>
      </div>
      <PayBreakdown slip={slip} />
      {PAY_LINE_GROUPS.map((group) => {
        const lines = slip.lines.filter((line) => line.group === group);
        return (
          lines.length > 0 && (
            <div key={group} className="mt-6">
              <div className="flex items-baseline justify-between gap-3 border-b border-accent-400 pb-1">
                <h2 className="text-[19px]">{group}</h2>
                <strong className="tnum text-[14px] font-semibold">
                  {formatMoney(sumMoney(lines.map((line) => line.amount)))}
                </strong>
              </div>
              <ul>
                {lines.map((line, index) => (
                  <li
                    key={index}
                    className="tnum flex items-baseline gap-3 border-b border-divider py-2 text-[14px]"
                  >
                    <span className="min-w-0 flex-1">
                      {line.label}
                      <span className="block text-[12.5px] text-neutral-600">
                        {payLineDetail(line)}
                      </span>
                    </span>
                    <span className="flex-none">{formatMoney(line.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        );
      })}
      {/[1-9]/.test(slip.employer) && (
        <p className="tnum mt-6 text-[13.5px] text-neutral-700">
          En plus de ce salaire, l’établissement verse {formatMoney(slip.employer)} de cotisations.
          Ce montant n’est pas retiré de la paie.
        </p>
      )}
    </Section>
  );
}
