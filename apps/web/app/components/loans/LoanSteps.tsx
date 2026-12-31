import { Form, useNavigation } from 'react-router';
import type { LoanDetail, PaymentSettings } from '@sge/shared';
import { Button, Field, Input, Section } from '~/components/ui';
import { useSchoolAccess } from '~/lib/school-access';
import { PaymentFields } from '../payments/PaymentFields';
import { ReasonButton } from '../payments/ReasonButton';
import { LoanTermsFields } from './LoanTermsFields';

/** Étape suivante d'une avance ou d'un prêt, selon son état et les droits de la personne connectée. */
export function LoanSteps({
  loan,
  settings,
  today,
}: {
  loan: LoanDetail;
  settings: PaymentSettings;
  today: string;
}) {
  const { can } = useSchoolAccess();
  const busy = useNavigation().state !== 'idle';
  const approver = can('loans.approve');
  const cashier = can('payments.write');
  const cancellable =
    approver &&
    ['Demandé', 'Accordé', 'Versé'].includes(loan.status) &&
    loan.repayments.every((line) => line.cancelledAt);
  return (
    <>
      {loan.status === 'Demandé' && approver && (
        <Section title="Décision">
          <Form method="post" className="flex flex-col gap-3">
            <input type="hidden" name="intent" value="approve" />
            <LoanTermsFields loan={loan} month={today.slice(0, 7)} withRate />
            <Button type="submit" icon="check" disabled={busy}>
              Accorder
            </Button>
          </Form>
          <div className="mt-3">
            <ReasonButton
              variant="secondary"
              label="Refuser"
              title="Refuser la demande"
              intent="refuse"
            />
          </div>
        </Section>
      )}
      {loan.status === 'Accordé' && cashier && (
        <Section title="Verser l’argent">
          <Form method="post" className="flex flex-col gap-3">
            <input type="hidden" name="intent" value="disburse" />
            <PaymentFields settings={settings} today={today} />
            <Button type="submit" icon="check" disabled={busy}>
              Enregistrer le versement
            </Button>
          </Form>
        </Section>
      )}
      {loan.status === 'Versé' && cashier && (
        <Section title="Remboursement direct">
          <Form method="post" className="flex flex-col gap-3" key={loan.repayments.length}>
            <input type="hidden" name="intent" value="repay" />
            <Field
              label="Montant reçu (FCFA)"
              hint="Pour un remboursement hors paie. Les retenues sur la paie s’enregistrent seules."
            >
              <Input name="amount" inputMode="decimal" required />
            </Field>
            <PaymentFields settings={settings} today={today} />
            <Button type="submit" variant="secondary" disabled={busy}>
              Enregistrer le remboursement
            </Button>
          </Form>
        </Section>
      )}
      {cancellable && loan.status !== 'Demandé' && (
        <div>
          <ReasonButton
            variant="secondary"
            label="Annuler cette opération"
            title="Annuler cette opération"
            intent="cancel"
            hint="Possible tant qu’aucun remboursement n’est enregistré ou prévu."
          />
        </div>
      )}
    </>
  );
}
