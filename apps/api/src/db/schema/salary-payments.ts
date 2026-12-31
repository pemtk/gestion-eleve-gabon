import {
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { users, files } from './accounts.js';
import { payrollPeriods, payslips } from './payroll.js';
import { organizations } from './platform.js';
import { staff } from './staff.js';

/* =================== Paiement des salaires, avances et prêts =================== */
const schoolId = () =>
  text('school_id')
    .notNull()
    .references(() => organizations.id);
const author = (name: string) =>
  text(name).references(() => users.id, { onDelete: 'set null' });
const at = (name: string) => timestamp(name, { withTimezone: true });
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
/** Annulation : une ligne d'argent ne s'efface jamais, elle s'annule avec un motif. */
const cancellation = () => ({
  cancelledAt: at('cancelled_at'),
  cancelledBy: author('cancelled_by'),
  cancelReason: text('cancel_reason').notNull().default(''),
});

/** Versement d'un salaire, total ou partiel, rapproché de son bulletin. */
export const salaryPayments = pgTable(
  'salary_payments',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    periodId: text('period_id').notNull(),
    /** Vide si le bulletin a disparu d'un nouveau calcul, après annulation de ses versements. */
    payslipId: text('payslip_id').references(() => payslips.id, {
      onDelete: 'set null',
    }),
    staffId: text('staff_id').notNull(),
    amount: money('amount').notNull(),
    paidOn: text('paid_on').notNull(),
    method: text('method').notNull(),
    account: text('account').notNull().default(''),
    reference: text('reference').notNull().default(''),
    fileId: text('file_id').references(() => files.id, {
      onDelete: 'set null',
    }),
    authorId: author('author_id'),
    createdAt: at('created_at').notNull().defaultNow(),
    ...cancellation(),
  },
  (t) => [
    index('salary_payments_slip_idx').on(t.payslipId),
    index('salary_payments_period_idx').on(t.periodId),
    index('salary_payments_school_day_idx').on(t.schoolId, t.paidOn),
    foreignKey({
      columns: [t.periodId, t.schoolId],
      foreignColumns: [payrollPeriods.id, payrollPeriods.schoolId],
      name: 'salary_payments_period_same_school_fk',
    }),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'salary_payments_staff_same_school_fk',
    }),
  ],
);

/** Avance ou prêt : demande, accord, versement, puis remboursements. */
export const staffLoans = pgTable(
  'staff_loans',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    kind: text('kind').notNull(),
    status: text('status').notNull().default('Demandé'),
    reason: text('reason').notNull(),
    amount: money('amount').notNull(),
    rate: numeric('rate', { precision: 5, scale: 2 }).notNull().default('0'),
    total: money('total').notNull(),
    months: integer('months').notNull(),
    monthly: money('monthly').notNull(),
    startMonth: text('start_month').notNull(),
    deferredMonths: jsonb('deferred_months')
      .$type<string[]>()
      .notNull()
      .default([]),
    requestedBy: author('requested_by'),
    requestedAt: at('requested_at').notNull().defaultNow(),
    decidedBy: author('decided_by'),
    decisionNote: text('decision_note').notNull().default(''),
    disbursedBy: author('disbursed_by'),
    paidOn: text('paid_on'),
    method: text('method').notNull().default(''),
    account: text('account').notNull().default(''),
    reference: text('reference').notNull().default(''),
  },
  (t) => [
    index('staff_loans_school_idx').on(t.schoolId, t.status),
    index('staff_loans_staff_idx').on(t.staffId),
    unique('staff_loans_id_school_uq').on(t.id, t.schoolId),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_loans_staff_same_school_fk',
    }),
  ],
);

/** Remboursement : retenue d'une paie (`periodId`, réécrite à chaque calcul du brouillon) ou versement direct. */
export const loanRepayments = pgTable(
  'loan_repayments',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    loanId: text('loan_id').notNull(),
    periodId: text('period_id'),
    amount: money('amount').notNull(),
    paidOn: text('paid_on'),
    method: text('method').notNull().default(''),
    account: text('account').notNull().default(''),
    reference: text('reference').notNull().default(''),
    authorId: author('author_id'),
    createdAt: at('created_at').notNull().defaultNow(),
    ...cancellation(),
  },
  (t) => [
    index('loan_repayments_loan_idx').on(t.loanId),
    uniqueIndex('loan_repayments_loan_period_uq').on(t.loanId, t.periodId),
    foreignKey({
      columns: [t.loanId, t.schoolId],
      foreignColumns: [staffLoans.id, staffLoans.schoolId],
      name: 'loan_repayments_loan_same_school_fk',
    }),
    foreignKey({
      columns: [t.periodId, t.schoolId],
      foreignColumns: [payrollPeriods.id, payrollPeriods.schoolId],
      name: 'loan_repayments_period_same_school_fk',
    }),
  ],
);
