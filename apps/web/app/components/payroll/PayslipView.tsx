import { PAY_LINE_GROUPS, formatMoney, type Payslip } from '@sge/shared';
import { Section } from '~/components/ui';

/** Contenu d'un bulletin : lignes par groupe, puis totaux. */
export function PayslipView({ slip }: { slip: Payslip }) {
  const totals = [
    ['Total brut', slip.gross],
    ['Total des retenues', slip.deductions],
    ...(/[1-9]/.test(slip.employer) ? [['Cotisations payées par l’employeur', slip.employer]] : []),
  ] as [string, string][];
  return (
    <Section>
      {PAY_LINE_GROUPS.map((group) => {
        const lines = slip.lines.filter((line) => line.group === group);
        return (
          lines.length > 0 && (
            <div key={group} className="mb-4">
              <h2 className="mb-1 text-[19px]">{group}</h2>
              <ul>
                {lines.map((line, index) => (
                  <li
                    key={index}
                    className="tnum flex items-baseline gap-3 border-b border-divider py-2 text-[14px]"
                  >
                    <span className="min-w-0 flex-1">
                      {line.label}
                      {(line.base || line.rate) && (
                        <span className="block text-[12.5px] text-neutral-600">
                          {[line.base && formatMoney(line.base), line.rate]
                            .filter(Boolean)
                            .join(line.rate === 'barème' ? ' · ' : ' × ')}
                        </span>
                      )}
                    </span>
                    <span className="flex-none">{formatMoney(line.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        );
      })}
      <dl className="tnum flex flex-col gap-1.5 text-[14px]">
        {totals.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd>{formatMoney(amount)}</dd>
          </div>
        ))}
        <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-accent-400 pt-3">
          <dt className="font-heading text-[21px]">Net à payer</dt>
          <dd className="font-heading text-[25px]">{formatMoney(slip.net)}</dd>
        </div>
      </dl>
    </Section>
  );
}
