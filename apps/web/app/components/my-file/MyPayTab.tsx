import { Link } from 'react-router';
import { formatMoney, monthLabel, payState, type MyPay } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { Section, Tag, toneOf } from '~/components/ui';

const ROW =
  'tnum flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-divider py-3 text-[14px] last:border-b-0';

/** Bulletins des paies clôturées, puis avances et prêts avec ce qui reste à rembourser. */
export function MyPayTab({ pay: { payslips, loans, bank }, home }: { pay: MyPay; home: string }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Section title="Mes bulletins">
        {!payslips.length && (
          <EmptyState
            icon="wallet"
            title="Aucun bulletin"
            text="Un bulletin apparaît ici dès que l’école clôture la paie du mois."
          />
        )}
        <ul>
          {payslips.map((slip) => {
            const state = payState(slip.net, slip.paid);
            return (
              <li key={slip.id} className={ROW}>
                <Link
                  to={`${home}/bulletin/${slip.id}`}
                  className="min-w-[130px] flex-1 first-letter:uppercase"
                >
                  {monthLabel(slip.month)}
                </Link>
                <span className="font-semibold">{formatMoney(slip.net)}</span>
                <Tag tone={toneOf(state)}>{state === 'À payer' ? 'Pas encore versé' : state}</Tag>
              </li>
            );
          })}
        </ul>
      </Section>
      {bank && (
        <Section title="Mon compte de versement" className="xl:order-last">
          <p className="tnum text-[14px]">
            {bank.kind} · {bank.institution}
            <span className="block">{bank.number}</span>
            <span className="block text-[12.5px] text-neutral-700">Au nom de {bank.holder}</span>
          </p>
          <p className="mt-2 text-[12.5px] text-neutral-600">
            Une erreur ? Signalez-la à l’administration de l’école.
          </p>
        </Section>
      )}
      <Section title="Mes avances et prêts">
        {!loans.length && <EmptyState icon="hand-coins" title="Aucune avance ni aucun prêt" />}
        <ul>
          {loans.map((loan) => {
            const next = loan.schedule.find((line) => !line.deferred);
            return (
              <li key={loan.id} className={ROW}>
                <div className="min-w-[180px] flex-1">
                  <span className="font-semibold">
                    {loan.kind} de {formatMoney(loan.amount)}
                  </span>
                  <span className="block text-[12.5px] text-neutral-700">
                    {loan.status === 'Versé' && `Reste ${formatMoney(loan.remaining)}`}
                    {loan.status === 'Versé' &&
                      next &&
                      ` · prochaine retenue de ${formatMoney(next.amount)} en ${monthLabel(next.month)}`}
                    {loan.status !== 'Versé' && (loan.decisionNote || loan.reason)}
                  </span>
                </div>
                <Tag tone={toneOf(loan.status)}>{loan.status}</Tag>
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
