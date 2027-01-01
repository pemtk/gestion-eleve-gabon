import { todayIso, type Payslip } from '@sge/shared';

/** Bulletin fictif, pour voir l'identité de l'école sur un document avant la première paie. */
export function samplePayslip(): Payslip {
  const line = (
    group: Payslip['lines'][number]['group'],
    label: string,
    amount: string,
  ) => ({ group, label, base: null, rate: null, amount });
  return {
    id: 'exemple',
    staffId: 'exemple',
    periodId: 'exemple',
    number: 'P-0000',
    name: 'Personne Exemple',
    jobTitle: 'Document d’exemple, sans valeur',
    month: todayIso().slice(0, 7),
    status: 'Clôturée',
    reference: 'EXEMPLE',
    contractReference: 'EXEMPLE',
    contractType: 'CDI',
    payMode: 'Mensuel',
    gross: '200000',
    net: '190000',
    deductions: '10000',
    warnings: [],
    paid: '0',
    taxableBase: '200000',
    employer: '0',
    lines: [
      line('Gains', 'Salaire de base', '200000'),
      line('Retenues', 'Retenue d’exemple', '-10000'),
    ],
    adjustments: [],
    payments: [],
  };
}
