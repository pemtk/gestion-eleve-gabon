import type { PayBracket } from '@sge/shared';
import { amount } from '~/components/staff/form-data';
import { flag, str } from '~/lib/form';

const decimal = (value: string) => value.replace(/\s/g, '').replace(',', '.');

/** Corps de la requête d'enregistrement d'une rubrique. */
export function payItemBody(fd: FormData) {
  const kind = str(fd, 'kind');
  const method = str(fd, 'method');
  const brackets = JSON.parse(str(fd, 'brackets') || '[]') as PayBracket[];
  const people = JSON.parse(str(fd, 'people') || 'null') as
    { staffId: string; amount: string | null }[] | null;
  return {
    name: str(fd, 'name'),
    kind,
    method,
    amount: amount(fd, 'amount'),
    rate: amount(fd, 'rate'),
    employerRate: amount(fd, 'employerRate'),
    ceiling: amount(fd, 'ceiling'),
    taxable: kind !== 'Prime ou indemnité' || flag(fd, 'taxable'),
    brackets:
      method === 'Barème'
        ? brackets.map(({ upTo, rate }) => ({
            upTo: upTo === null ? null : decimal(upTo),
            rate: decimal(rate),
          }))
        : [],
    everyone: !people,
    people: (people ?? []).map((person) => ({
      staffId: person.staffId,
      amount: method === 'Montant' && person.amount ? decimal(person.amount) : null,
    })),
  };
}

/** Corps de la requête d'ajout d'un élément propre à un bulletin. */
export function adjustmentBody(fd: FormData) {
  const gain = flag(fd, 'gain');
  return {
    label: str(fd, 'label'),
    gain,
    taxable: gain && flag(fd, 'taxable'),
    amount: amount(fd, 'amount') ?? '',
  };
}
