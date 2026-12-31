/**
 * Calcul d'un bulletin de paie, en décimaux exacts (entiers de centimes, jamais de nombre flottant).
 * Aucun taux n'est fourni ici : cotisations et impôts viennent des rubriques saisies par l'école.
 */
export const PAY_ITEM_KINDS = ['Prime ou indemnité', 'Cotisation', 'Impôt', 'Retenue'] as const;
export type PayItemKind = (typeof PAY_ITEM_KINDS)[number];
export const PAY_ITEM_METHODS = ['Montant', 'Taux', 'Barème'] as const;
export type PayItemMethod = (typeof PAY_ITEM_METHODS)[number];

export interface PayBracket {
  /** Limite haute de la tranche ; null pour la dernière. */
  upTo: string | null;
  rate: string;
}
/** Règle d'une rubrique, telle que l'école l'a saisie. */
export interface PayRule {
  name: string;
  kind: PayItemKind;
  method: PayItemMethod;
  amount: string | null;
  rate: string | null;
  /** Part patronale d'une cotisation (en %), sans effet sur le net. */
  employerRate: string | null;
  /** Salaire maximal pris en compte par une cotisation. */
  ceiling: string | null;
  /** Une prime soumise entre dans la base des cotisations et des impôts. */
  taxable: boolean;
  brackets: PayBracket[];
}
export interface PayAdjustmentInput {
  label: string;
  gain: boolean;
  taxable: boolean;
  amount: string;
}
export interface PayInput {
  /** Salaire mensuel du contrat, s'il en a un. */
  baseSalary: string | null;
  hourlyRate: string | null;
  /** Minutes de cours validées sur le mois. */
  minutes: number;
  unpaidDays: number;
  /** Nombre de jours d'un mois payé, choisi par l'école ; null = aucune retenue d'absence calculée. */
  dayDivisor: number | null;
  rules: PayRule[];
  adjustments: PayAdjustmentInput[];
}

export const PAY_LINE_GROUPS = ['Gains', 'Cotisations', 'Impôts', 'Retenues'] as const;
export interface PayLine {
  group: (typeof PAY_LINE_GROUPS)[number];
  label: string;
  /** Base et taux, écrits pour être relus sur le bulletin. */
  base: string | null;
  rate: string | null;
  /** Montant signé : positif pour un gain, négatif pour ce qui est retiré. */
  amount: string;
}
export interface PayResult {
  lines: PayLine[];
  gross: string;
  /** Base des cotisations et des impôts. */
  taxableBase: string;
  deductions: string;
  net: string;
  employer: string;
}

const RATE_SCALE = 10_000n;

/** « 1500.5 » → 150050n (centimes). */
export function toCents(amount: string): bigint {
  const negative = amount.startsWith('-');
  const [whole = '0', decimals = ''] = amount.replace('-', '').split('.');
  const cents = BigInt(whole) * 100n + BigInt(decimals.padEnd(2, '0').slice(0, 2));
  return negative ? -cents : cents;
}
export function fromCents(cents: bigint): string {
  const abs = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}
/** Somme exacte de montants en texte. */
export const sumMoney = (amounts: string[]) =>
  fromCents(amounts.reduce((total, amount) => total + toCents(amount), 0n));

/** Division arrondie au franc le plus proche (le franc CFA n'a pas de centimes). Valeurs positives uniquement. */
export const toFranc = (numerator: bigint, denominator: bigint) => {
  const unit = denominator * 100n;
  return ((numerator + unit / 2n) / unit) * 100n;
};
const rateOf = (rate: string) => {
  const [whole = '0', decimals = ''] = rate.split('.');
  return BigInt(whole) * RATE_SCALE + BigInt(decimals.padEnd(4, '0').slice(0, 4));
};
const percent = (base: bigint, rate: string) => toFranc(base * rateOf(rate), RATE_SCALE * 100n);
const min = (a: bigint, b: bigint) => (a < b ? a : b);
const positive = (value: bigint) => (value > 0n ? value : 0n);

/** Impôt par tranches : chaque taux ne porte que sur la part du revenu située dans sa tranche. */
function byBrackets(base: bigint, brackets: PayBracket[]): bigint {
  let total = 0n;
  let from = 0n;
  for (const { upTo, rate } of brackets) {
    const to = upTo ? min(toCents(upTo), base) : base;
    if (to > from) total += (to - from) * rateOf(rate);
    from = upTo ? toCents(upTo) : base;
    if (from >= base) break;
  }
  return toFranc(total, RATE_SCALE * 100n);
}

const hoursText = (minutes: number) =>
  `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}`;

export function calculatePay(input: PayInput): PayResult {
  const lines: PayLine[] = [];
  const add = (
    group: PayLine['group'],
    label: string,
    amount: bigint,
    base: string | null = null,
    rate: string | null = null,
  ) => {
    if (amount) lines.push({ group, label, base, rate, amount: fromCents(amount) });
    return amount;
  };
  const rules = (kind: PayItemKind) => input.rules.filter((rule) => rule.kind === kind);
  const percentText = (rate: string) => `${rate.replace('.', ',')} %`;

  const salary = input.baseSalary ? toCents(input.baseSalary) : 0n;
  let taxable = add('Gains', 'Salaire de base', salary);
  if (input.hourlyRate)
    taxable += add(
      'Gains',
      'Heures de cours validées',
      toFranc(toCents(input.hourlyRate) * BigInt(input.minutes), 60n),
      input.hourlyRate,
      hoursText(input.minutes),
    );
  if (input.dayDivisor && input.unpaidDays && salary) {
    // Les jours sont comptés au centième pour accepter une demi-journée.
    const days = BigInt(Math.round(input.unpaidDays * 100));
    const lost = toFranc(salary * days, BigInt(input.dayDivisor) * 100n);
    taxable -= min(lost, salary);
    add(
      'Gains',
      'Absences non rémunérées',
      -min(lost, salary),
      fromCents(salary),
      `${String(input.unpaidDays).replace('.', ',')} / ${input.dayDivisor} j`,
    );
  }
  let untaxed = 0n;
  const gain = (
    label: string,
    amount: bigint,
    isTaxable: boolean,
    base?: string,
    rate?: string,
  ) => {
    add('Gains', label, amount, base, rate);
    if (isTaxable) taxable += amount;
    else untaxed += amount;
  };
  for (const rule of rules('Prime ou indemnité')) {
    if (rule.method === 'Taux')
      gain(
        rule.name,
        percent(salary, rule.rate ?? '0'),
        rule.taxable,
        fromCents(salary),
        percentText(rule.rate ?? '0'),
      );
    else gain(rule.name, toCents(rule.amount ?? '0'), rule.taxable);
  }
  for (const line of input.adjustments.filter((adjustment) => adjustment.gain))
    gain(line.label, toCents(line.amount), line.taxable);
  const gross = taxable + untaxed;

  let contributions = 0n;
  let employer = 0n;
  for (const rule of rules('Cotisation')) {
    const base = rule.ceiling ? min(taxable, toCents(rule.ceiling)) : taxable;
    const amount =
      rule.method === 'Taux' ? percent(base, rule.rate ?? '0') : toCents(rule.amount ?? '0');
    contributions += amount;
    if (rule.employerRate) employer += percent(base, rule.employerRate);
    add(
      'Cotisations',
      rule.name,
      -amount,
      rule.method === 'Taux' ? fromCents(base) : null,
      rule.method === 'Taux' ? percentText(rule.rate ?? '0') : null,
    );
  }

  const taxBase = positive(taxable - contributions);
  let withheld = 0n;
  for (const rule of rules('Impôt')) {
    const amount =
      rule.method === 'Barème'
        ? byBrackets(taxBase, rule.brackets)
        : rule.method === 'Taux'
          ? percent(taxBase, rule.rate ?? '0')
          : toCents(rule.amount ?? '0');
    withheld += amount;
    add(
      'Impôts',
      rule.name,
      -amount,
      rule.method === 'Montant' ? null : fromCents(taxBase),
      rule.method === 'Barème'
        ? 'barème'
        : rule.method === 'Taux'
          ? percentText(rule.rate ?? '0')
          : null,
    );
  }
  for (const rule of rules('Retenue')) {
    const isRate = rule.method === 'Taux';
    const amount = isRate ? percent(gross, rule.rate ?? '0') : toCents(rule.amount ?? '0');
    withheld += amount;
    add(
      'Retenues',
      rule.name,
      -amount,
      isRate ? fromCents(gross) : null,
      isRate ? percentText(rule.rate ?? '0') : null,
    );
  }
  for (const line of input.adjustments.filter((adjustment) => !adjustment.gain)) {
    withheld += toCents(line.amount);
    add('Retenues', line.label, -toCents(line.amount));
  }
  const deductions = contributions + withheld;
  return {
    lines,
    gross: fromCents(gross),
    taxableBase: fromCents(taxable),
    deductions: fromCents(deductions),
    net: fromCents(gross - deductions),
    employer: fromCents(employer),
  };
}
