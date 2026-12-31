import { formatMoney, payBreakdown, type Payslip } from '@sge/shared';

const COLORS = {
  Cotisations: 'bg-neutral-700',
  Impôts: 'bg-neutral-500',
  Retenues: 'bg-neutral-400',
} as const;

/** Du brut au net : une barre proportionnelle et le montant de chaque part, comme sur le bulletin imprimé. */
export function PayBreakdown({ slip }: { slip: Payslip }) {
  const { withheld, net } = payBreakdown(slip);
  if (!withheld.length || net.share <= 0) return null;
  const parts = [
    { label: 'Net à payer', ...net, color: 'bg-accent-500' },
    ...withheld.map((part) => ({ ...part, color: COLORS[part.label] })),
  ];
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[19px]">Du brut au net</h2>
        <span className="tnum text-[14px]">Salaire brut : {formatMoney(slip.gross)}</span>
      </div>
      <div className="mt-2 flex h-4 gap-px overflow-hidden rounded-sm" aria-hidden="true">
        {parts.map((part) => (
          <span key={part.label} className={part.color} style={{ flexGrow: part.share }} />
        ))}
      </div>
      <dl className="tnum mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {parts.map((part) => (
          <div key={part.label}>
            <dt className="flex items-center gap-1.5 text-[12.5px] text-neutral-700">
              <span
                className={`h-2 w-2 flex-none rounded-[2px] ${part.color}`}
                aria-hidden="true"
              />
              {part.label}
            </dt>
            <dd className="text-[14.5px] font-semibold">{formatMoney(part.amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
