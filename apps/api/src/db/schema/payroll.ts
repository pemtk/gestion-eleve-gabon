import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { PayBracket, PayLine } from '@sge/shared';
import { users } from './accounts.js';
import { organizations } from './platform.js';
import { staff } from './staff.js';

/* ============================== Paie ============================== */
const schoolId = () =>
  text('school_id')
    .notNull()
    .references(() => organizations.id);
const author = (name: string) =>
  text(name).references(() => users.id, { onDelete: 'set null' });
const at = (name: string) => timestamp(name, { withTimezone: true });
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
const rate = (name: string) => numeric(name, { precision: 7, scale: 4 });

/** Rubrique de paie saisie par l'école (prime, cotisation, impôt, retenue). Scovia n'en fournit aucune. */
export const payItems = pgTable(
  'pay_items',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    name: text('name').notNull(),
    kind: text('kind').notNull(),
    method: text('method').notNull(),
    amount: money('amount'),
    rate: rate('rate'),
    employerRate: rate('employer_rate'),
    ceiling: money('ceiling'),
    taxable: boolean('taxable').notNull().default(true),
    brackets: jsonb('brackets').$type<PayBracket[]>().notNull().default([]),
    everyone: boolean('everyone').notNull().default(true),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('pay_items_school_name_uq').on(t.schoolId, t.name),
    unique('pay_items_id_school_uq').on(t.id, t.schoolId),
  ],
);

/** Personnes concernées par une rubrique qui ne s'applique pas à tous, avec un montant propre éventuel. */
export const payItemPeople = pgTable(
  'pay_item_people',
  {
    schoolId: schoolId(),
    itemId: text('item_id').notNull(),
    staffId: text('staff_id').notNull(),
    amount: money('amount'),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.staffId] }),
    foreignKey({
      columns: [t.itemId, t.schoolId],
      foreignColumns: [payItems.id, payItems.schoolId],
      name: 'pay_item_people_item_same_school_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'pay_item_people_staff_same_school_fk',
    }),
  ],
);

/** Paie d'un mois : Brouillon (recalculable), Validée (figée), Clôturée (bulletins définitifs). */
export const payrollPeriods = pgTable(
  'payroll_periods',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    month: text('month').notNull(),
    status: text('status').notNull().default('Brouillon'),
    withoutContract: jsonb('without_contract')
      .$type<{ id: string; name: string }[]>()
      .notNull()
      .default([]),
    createdBy: author('created_by'),
    createdAt: at('created_at').notNull().defaultNow(),
    validatedBy: author('validated_by'),
    closedBy: author('closed_by'),
    closedAt: at('closed_at'),
  },
  (t) => [
    uniqueIndex('payroll_periods_school_month_uq').on(t.schoolId, t.month),
    unique('payroll_periods_id_school_uq').on(t.id, t.schoolId),
  ],
);

/** Bulletin : tout y est recopié, pour qu'un changement de contrat ou de rubrique ne modifie jamais une paie passée. */
export const payslips = pgTable(
  'payslips',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    periodId: text('period_id').notNull(),
    staffId: text('staff_id').notNull(),
    reference: text('reference').notNull(),
    number: text('number').notNull(),
    name: text('name').notNull(),
    jobTitle: text('job_title').notNull(),
    contractReference: text('contract_reference').notNull(),
    contractType: text('contract_type').notNull(),
    payMode: text('pay_mode').notNull(),
    lines: jsonb('lines').$type<PayLine[]>().notNull(),
    warnings: jsonb('warnings').$type<string[]>().notNull().default([]),
    gross: money('gross').notNull(),
    taxableBase: money('taxable_base').notNull(),
    deductions: money('deductions').notNull(),
    net: money('net').notNull(),
    employer: money('employer').notNull(),
  },
  (t) => [
    uniqueIndex('payslips_period_staff_uq').on(t.periodId, t.staffId),
    index('payslips_staff_idx').on(t.staffId),
    foreignKey({
      columns: [t.periodId, t.schoolId],
      foreignColumns: [payrollPeriods.id, payrollPeriods.schoolId],
      name: 'payslips_period_same_school_fk',
    }),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'payslips_staff_same_school_fk',
    }),
  ],
);

/** Élément propre à un bulletin (rappel, heures supplémentaires, retenue exceptionnelle), conservé d'un calcul à l'autre. */
export const payAdjustments = pgTable(
  'pay_adjustments',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    periodId: text('period_id').notNull(),
    staffId: text('staff_id').notNull(),
    label: text('label').notNull(),
    gain: boolean('gain').notNull(),
    taxable: boolean('taxable').notNull(),
    amount: money('amount').notNull(),
    authorId: author('author_id'),
    position: integer('position').generatedAlwaysAsIdentity(),
  },
  (t) => [
    index('pay_adjustments_period_idx').on(t.periodId),
    foreignKey({
      columns: [t.periodId, t.schoolId],
      foreignColumns: [payrollPeriods.id, payrollPeriods.schoolId],
      name: 'pay_adjustments_period_same_school_fk',
    }),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'pay_adjustments_staff_same_school_fk',
    }),
  ],
);

/** Copie des bulletins d'une paie clôturée au moment où elle est rouverte, avec le motif : en ajout seul. */
export const payrollRevisions = pgTable(
  'payroll_revisions',
  {
    id: serial('id').primaryKey(),
    schoolId: schoolId(),
    periodId: text('period_id').notNull(),
    reason: text('reason').notNull(),
    net: money('net').notNull(),
    payslips: jsonb('payslips').notNull(),
    authorId: author('author_id'),
    at: at('at').notNull().defaultNow(),
  },
  (t) => [
    index('payroll_revisions_period_idx').on(t.periodId),
    foreignKey({
      columns: [t.periodId, t.schoolId],
      foreignColumns: [payrollPeriods.id, payrollPeriods.schoolId],
      name: 'payroll_revisions_period_same_school_fk',
    }),
  ],
);
