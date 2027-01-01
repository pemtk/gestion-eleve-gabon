import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import type { PayrollPeriodDetail } from '@sge/shared';
import { Button, Dialog, Field, Input, LinkButton } from '~/components/ui';
import { useSchoolAccess } from '~/lib/school-access';

/** Étapes d'une paie selon son état : recalculer, valider, clôturer, imprimer ou rouvrir. */
export function PeriodActions({
  period,
  children,
}: {
  period: PayrollPeriodDetail;
  /** Action principale d'une paie clôturée (payer). */
  children?: React.ReactNode;
}) {
  const busy = useNavigation().state !== 'idle';
  const { can } = useSchoolAccess();
  const [asking, setAsking] = useState<'close' | 'reopen' | null>(null);
  const validator = can('payroll.validate');
  const step = (intent: string, label: string, primary = false) => (
    <Form method="post">
      <input type="hidden" name="intent" value={intent} />
      <Button type="submit" variant={primary ? 'primary' : 'secondary'} disabled={busy}>
        {label}
      </Button>
    </Form>
  );
  return (
    <div className="flex flex-wrap gap-2">
      {period.status === 'Brouillon' && (
        <>
          {validator && period.rows.length > 0 && step('validate', 'Valider la paie', true)}
          {step('calculate', 'Recalculer')}
        </>
      )}
      {period.status === 'Validée' && validator && (
        <>
          <Button onClick={() => setAsking('close')}>Clôturer la paie</Button>
          {step('unvalidate', 'Revenir au brouillon')}
        </>
      )}
      {period.status === 'Clôturée' && (
        <>
          {children}
          <LinkButton
            to={`/ecole/bulletins.pdf?paie=${period.id}`}
            reloadDocument
            icon="download"
            variant="secondary"
          >
            Tous les bulletins (PDF)
          </LinkButton>
          {validator && !/[1-9]/.test(period.paid) && (
            <Button variant="secondary" onClick={() => setAsking('reopen')}>
              Rouvrir la paie
            </Button>
          )}
        </>
      )}
      <Dialog
        open={!!asking}
        title={asking === 'close' ? 'Clôturer cette paie ?' : 'Rouvrir cette paie ?'}
        onClose={() => setAsking(null)}
      >
        {asking && (
          <Form
            method="post"
            className="flex flex-col gap-3"
            onSubmit={() => setTimeout(() => setAsking(null), 0)}
          >
            <input type="hidden" name="intent" value={asking} />
            <p className="text-[14px]">
              {asking === 'close'
                ? 'Les bulletins deviennent définitifs et imprimables. Une correction demandera de rouvrir la paie, avec un motif.'
                : 'Une copie des bulletins actuels est conservée avec votre nom et le motif.'}
            </p>
            {asking === 'reopen' && (
              <Field label="Motif">
                <Input name="reason" required maxLength={300} />
              </Field>
            )}
            <Button type="submit">{asking === 'close' ? 'Clôturer' : 'Rouvrir'}</Button>
          </Form>
        )}
      </Dialog>
    </div>
  );
}
