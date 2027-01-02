import {
  foreignKey,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { users } from './accounts.js';
import { organizations } from './platform.js';
import { classes, students } from './school.js';

/* =================== Frais de scolarité : tarifs, sommes dues, encaissements =================== */
const schoolId = () =>
  text('school_id')
    .notNull()
    .references(() => organizations.id);
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
const at = (name: string) => timestamp(name, { withTimezone: true });
const author = (name: string) =>
  text(name).references(() => users.id, { onDelete: 'set null' });

/** Tarif d'une année (« Inscription », « Scolarité du 1er trimestre ») et sa date limite. */
export const fees = pgTable(
  'fees',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    year: text('year').notNull(),
    label: text('label').notNull(),
    amount: money('amount').notNull(),
    dueOn: text('due_on').notNull(),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('fees_id_school_uq').on(t.id, t.schoolId),
    index('fees_school_year_idx').on(t.schoolId, t.year),
  ],
);

/** Classes concernées par un tarif ; sans ligne ici, il vaut pour toute l'école. */
export const feeClasses = pgTable(
  'fee_classes',
  {
    schoolId: schoolId(),
    feeId: text('fee_id').notNull(),
    classId: text('class_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.feeId, t.classId] }),
    foreignKey({
      columns: [t.feeId, t.schoolId],
      foreignColumns: [fees.id, fees.schoolId],
      name: 'fee_classes_fee_same_school_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [t.classId, t.schoolId],
      foreignColumns: [classes.id, classes.schoolId],
      name: 'fee_classes_class_same_school_fk',
    }),
  ],
);

/** Somme due par un élève pour un tarif : elle reste due après son départ ou l'année suivante. */
export const studentFees = pgTable(
  'student_fees',
  {
    schoolId: schoolId(),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    feeId: text('fee_id').notNull(),
    discount: money('discount').notNull().default('0'),
    discountReason: text('discount_reason').notNull().default(''),
  },
  (t) => [
    primaryKey({ columns: [t.studentId, t.feeId] }),
    index('student_fees_school_idx').on(t.schoolId),
    foreignKey({
      columns: [t.feeId, t.schoolId],
      foreignColumns: [fees.id, fees.schoolId],
      name: 'student_fees_fee_same_school_fk',
    }).onDelete('cascade'),
  ],
);

/** Encaissement : il ne s'efface jamais, il s'annule avec un motif. Le numéro de reçu suit sans trou dans chaque école. */
export const feePayments = pgTable(
  'fee_payments',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id),
    receipt: integer('receipt').notNull(),
    amount: money('amount').notNull(),
    /** Reste dû juste après ce versement, imprimé sur le reçu. */
    leftAfter: money('left_after').notNull(),
    paidOn: text('paid_on').notNull(),
    method: text('method').notNull(),
    account: text('account').notNull().default(''),
    reference: text('reference').notNull().default(''),
    payer: text('payer').notNull().default(''),
    authorId: author('author_id'),
    createdAt: at('created_at').notNull().defaultNow(),
    cancelledAt: at('cancelled_at'),
    cancelledBy: author('cancelled_by'),
    cancelReason: text('cancel_reason').notNull().default(''),
  },
  (t) => [
    uniqueIndex('fee_payments_school_receipt_uq').on(t.schoolId, t.receipt),
    index('fee_payments_student_idx').on(t.studentId),
    index('fee_payments_school_day_idx').on(t.schoolId, t.paidOn),
  ],
);
