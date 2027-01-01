import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { users } from './accounts.js';
import { organizations } from './platform.js';
import { teachers } from './school.js';
import { staff } from './staff.js';

/* ============================== Présences, congés et heures de cours ============================== */
const schoolId = () =>
  text('school_id')
    .notNull()
    .references(() => organizations.id);
const author = (name: string) =>
  text(name).references(() => users.id, { onDelete: 'set null' });
const at = (name: string) => timestamp(name, { withTimezone: true });

/** Pointage d'un membre du personnel pour un jour. L'absence de ligne signifie « non pointé », jamais « présent ». */
export const staffAttendance = pgTable(
  'staff_attendance',
  {
    id: serial('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    status: text('status').notNull(),
    minutes: integer('minutes'),
    justified: boolean('justified').notNull().default(false),
    note: text('note').notNull().default(''),
    authorId: author('author_id'),
    updatedAt: at('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('staff_attendance_staff_date_uq').on(t.staffId, t.date),
    index('staff_attendance_school_date_idx').on(t.schoolId, t.date),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_attendance_staff_same_school_fk',
    }),
  ],
);

/** Demande de congé ou de permission. Le nombre de jours, le retrait du solde et la retenue de salaire sont fixés à la demande. */
export const staffLeaves = pgTable(
  'staff_leaves',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    type: text('type').notNull(),
    deducts: boolean('deducts').notNull(),
    unpaid: boolean('unpaid').notNull().default(false),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(),
    days: numeric('days', { precision: 6, scale: 2 }).notNull(),
    reason: text('reason').notNull().default(''),
    status: text('status').notNull().default('Demandé'),
    createdBy: author('created_by'),
    createdAt: at('created_at').notNull().defaultNow(),
    reviewedBy: author('reviewed_by'),
    reviewedAt: at('reviewed_at'),
    decidedBy: author('decided_by'),
    decidedAt: at('decided_at'),
    decisionNote: text('decision_note').notNull().default(''),
  },
  (t) => [
    index('staff_leaves_staff_idx').on(t.staffId, t.startDate),
    index('staff_leaves_school_status_idx').on(t.schoolId, t.status),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_leaves_staff_same_school_fk',
    }),
  ],
);

/** Droits à congé accordés ou corrigés : en ajout seul, une erreur se corrige par une régularisation. */
export const staffLeaveCredits = pgTable(
  'staff_leave_credits',
  {
    id: serial('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    kind: text('kind').notNull(),
    days: numeric('days', { precision: 6, scale: 2 }).notNull(),
    note: text('note').notNull().default(''),
    authorId: author('author_id'),
    at: at('at').notNull().defaultNow(),
  },
  (t) => [
    index('staff_leave_credits_staff_idx').on(t.staffId),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_leave_credits_staff_same_school_fk',
    }),
  ],
);

/**
 * Ce qui s'est passé pour un cours prévu. Horaire, classe et matière sont recopiés : modifier ou supprimer
 * le créneau de l'emploi du temps ne change jamais des heures déjà suivies ou validées.
 */
export const teachingSessions = pgTable(
  'teaching_sessions',
  {
    id: serial('id').primaryKey(),
    schoolId: schoolId(),
    /** Créneau d'origine (sans clé étrangère : il peut disparaître de l'emploi du temps). */
    entryId: text('entry_id').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    className: text('class_name').notNull(),
    subject: text('subject').notNull(),
    teacherId: text('teacher_id').notNull(),
    status: text('status').notNull(),
    substituteId: text('substitute_id'),
    heldOn: date('held_on', { mode: 'string' }),
    recordedBy: author('recorded_by'),
    validatedBy: author('validated_by'),
    validatedAt: at('validated_at'),
  },
  (t) => [
    uniqueIndex('teaching_sessions_entry_date_uq').on(t.entryId, t.date),
    index('teaching_sessions_school_date_idx').on(t.schoolId, t.date),
    foreignKey({
      columns: [t.teacherId, t.schoolId],
      foreignColumns: [teachers.id, teachers.schoolId],
      name: 'teaching_sessions_teacher_same_school_fk',
    }),
    foreignKey({
      columns: [t.substituteId, t.schoolId],
      foreignColumns: [teachers.id, teachers.schoolId],
      name: 'teaching_sessions_substitute_same_school_fk',
    }),
  ],
);
