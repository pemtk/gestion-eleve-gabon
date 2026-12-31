import { formatMoney, type PayItem } from '@sge/shared';

const percent = (rate: string) => `${rate.replace('.', ',')} %`;

/** Règle d'une rubrique en une phrase : « 3,5 % · plafond 600 000 FCFA · employeur 10 % ». */
export function itemRule(item: PayItem): string {
  return [
    item.amount && formatMoney(item.amount),
    item.rate && percent(item.rate),
    item.brackets.length > 0 && `barème à ${item.brackets.length} tranches`,
    item.ceiling && `plafond ${formatMoney(item.ceiling)}`,
    item.employerRate && `employeur ${percent(item.employerRate)}`,
    item.kind === 'Prime ou indemnité' && !item.taxable && 'non soumise aux cotisations',
  ]
    .filter(Boolean)
    .join(' · ');
}
