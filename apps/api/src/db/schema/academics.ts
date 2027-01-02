import type { ReportCardContent } from '@sge/shared';
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { organizations } from './platform.js';
import { classes, students } from './school.js';

/** Évaluation (interrogation, devoir…) donnée à une classe dans une matière et un trimestre. */
export const evaluations = pgTable(
  'evaluations',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    classId: text('class_id').notNull(),
    subject: text('subject').notNull(),
    /** Libellé de l'année scolaire (« 2026–2027 ») : les notes des années passées restent consultables. */
    year: text('year').notNull().default(''),
    trimester: text('trimester').notNull(),
    label: text('label').notNull(),
    coefficient: integer('coefficient').notNull().default(1),
    /** Date de l'évaluation (ISO). */
    heldOn: text('held_on').notNull(),
    teacherId: text('teacher_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('evaluations_class_subject_term_label_uq').on(
      t.classId,
      t.subject,
      t.year,
      t.trimester,
      t.label,
    ),
    index('evaluations_school_idx').on(t.schoolId),
    foreignKey({
      columns: [t.classId, t.schoolId],
      foreignColumns: [classes.id, classes.schoolId],
      name: 'evaluations_class_same_school_fk',
    }),
  ],
);

/** Note d'un élève à une évaluation (publiée dès qu'elle existe ; corrigée par l'école avec motif). */
export const grades = pgTable(
  'grades',
  {
    id: serial('id').primaryKey(),
    evaluationId: text('evaluation_id')
      .notNull()
      .references(() => evaluations.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    value: real('value').notNull(),
    comment: text('comment').notNull().default(''),
  },
  (t) => [
    uniqueIndex('grades_evaluation_student_uq').on(t.evaluationId, t.studentId),
  ],
);

/** Coefficient de chaque matière dans la moyenne générale : valeur de l'école, pour toutes ses classes. */
export const schoolSubjects = pgTable(
  'school_subjects',
  {
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    coefficient: integer('coefficient').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.schoolId, t.name] })],
);

/** Coefficient d'une matière propre à une classe ; il remplace celui de l'école. */
export const classSubjects = pgTable(
  'class_subjects',
  {
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    classId: text('class_id').notNull(),
    subject: text('subject').notNull(),
    coefficient: integer('coefficient').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.subject] }),
    index('class_subjects_school_idx').on(t.schoolId),
    foreignKey({
      columns: [t.classId, t.schoolId],
      foreignColumns: [classes.id, classes.schoolId],
      name: 'class_subjects_class_same_school_fk',
    }).onDelete('cascade'),
  ],
);

/** Appréciation d'un enseignant sur le trimestre d'un élève, dans sa matière. */
export const subjectRemarks = pgTable(
  'subject_remarks',
  {
    id: serial('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    year: text('year').notNull(),
    trimester: text('trimester').notNull(),
    subject: text('subject').notNull(),
    text: text('text').notNull(),
    teacherId: text('teacher_id'),
  },
  (t) => [
    uniqueIndex('subject_remarks_student_term_subject_uq').on(
      t.studentId,
      t.year,
      t.trimester,
      t.subject,
    ),
  ],
);

/** Bulletin d'un élève pour un trimestre : l'appréciation se prépare, le contenu est figé à la publication. */
export const reportCards = pgTable(
  'report_cards',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    year: text('year').notNull(),
    trimester: text('trimester').notNull(),
    appreciation: text('appreciation').notNull().default(''),
    content: jsonb('content').$type<ReportCardContent>(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('report_cards_student_term_uq').on(
      t.studentId,
      t.year,
      t.trimester,
    ),
    index('report_cards_school_idx').on(t.schoolId),
  ],
);

export const gradeCorrections = pgTable('grade_corrections', {
  id: serial('id').primaryKey(),
  gradeId: integer('grade_id')
    .notNull()
    .references(() => grades.id, { onDelete: 'cascade' }),
  fromValue: real('from_value').notNull(),
  toValue: real('to_value').notNull(),
  reason: text('reason').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});
