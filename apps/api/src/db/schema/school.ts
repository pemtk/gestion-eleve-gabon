import { sql } from 'drizzle-orm';
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { organizations } from './platform.js';
import { users } from './accounts.js';

/* ============================== Établissement ============================== */
export const classes = pgTable(
  'classes',
  {
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    level: text('level').notNull(),
    capacity: integer('capacity').notNull(),
    completion: integer('completion').notNull().default(0),
    alert: text('alert'),
  },
  (t) => [
    uniqueIndex('classes_school_name_uq').on(t.schoolId, t.name),
    unique('classes_id_school_uq').on(t.id, t.schoolId),
  ],
);

export const students = pgTable(
  'students',
  {
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    id: text('id').primaryKey(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    /** Matricule, propre à l'école (« E-0001 » s'il n'est pas saisi). */
    number: text('number').notNull(),
    /** « F » ou « M » ; vide = non renseigné, comme les champs suivants. */
    sex: text('sex').notNull().default(''),
    birthDate: text('birth_date').notNull().default(''),
    birthPlace: text('birth_place').notNull().default(''),
    address: text('address').notNull().default(''),
    /** Classe actuelle ; null après un départ : l'élève quitte ainsi les appels, listes et effectifs, et ses notes restent. */
    classId: text('class_id'),
    /** Départ : jour (AAAA-MM-JJ), motif et dernière classe fréquentée. */
    leftOn: text('left_on'),
    leftReason: text('left_reason'),
    lastClass: text('last_class'),
    /** Compte de l'élève, une fois activé (ses points et son temps de travail y sont rattachés). */
    userId: text('user_id')
      .references(() => users.id)
      .unique(),
    /** Téléphone de l'élève lui-même, s'il en a un : sans lui, pas de compte élève. */
    phone: text('phone'),
    /** Code d'invitation parent (8 chiffres), et date après laquelle il ne rattache plus sans l'accord de l'école. */
    code: text('code').notNull().unique(),
    codeExpiresAt: timestamp('code_expires_at', { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '180 days'`),
    activated: boolean('activated').notNull().default(false),
    smsSent: boolean('sms_sent').notNull().default(false),
  },
  (t) => [
    index('students_school_idx').on(t.schoolId),
    uniqueIndex('students_school_number_uq').on(t.schoolId, t.number),
    // La classe d'un élève doit appartenir à la même école que l'élève (garantie assurée par la base).
    foreignKey({
      columns: [t.classId, t.schoolId],
      foreignColumns: [classes.id, classes.schoolId],
      name: 'students_class_same_school_fk',
    }),
  ],
);

/** Personnes à joindre pour un élève (père, mère, tuteur…), saisies par l'école. Ce ne sont pas des comptes : voir `student_parents`. */
export const studentContacts = pgTable(
  'student_contacts',
  {
    id: serial('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    relation: text('relation').notNull(),
    phone: text('phone').notNull(),
  },
  (t) => [
    index('student_contacts_student_idx').on(t.studentId),
    index('student_contacts_school_phone_idx').on(t.schoolId, t.phone),
  ],
);

export const studentParents = pgTable(
  'student_parents',
  {
    id: serial('id').primaryKey(),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    relation: text('relation').notNull(),
    /** Compte du parent ; null tant que ce parent n'a pas d'application. */
    parentUserId: text('parent_user_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
  },
  (t) => [
    uniqueIndex('student_parents_student_user_uq').on(
      t.studentId,
      t.parentUserId,
    ),
  ],
);

export const teachers = pgTable(
  'teachers',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    /** Compte de l'enseignant, une fois activé. */
    userId: text('user_id')
      .references(() => users.id)
      .unique(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    status: text('status').notNull(),
    /** Jour du départ (AAAA-MM-JJ) ; null tant que l'enseignant est en poste. */
    leftOn: text('left_on'),
  },
  (t) => [
    index('teachers_school_idx').on(t.schoolId),
    unique('teachers_id_school_uq').on(t.id, t.schoolId),
  ],
);

export const linkRequests = pgTable('link_requests', {
  schoolId: text('school_id')
    .notNull()
    .references(() => organizations.id),
  id: text('id').primaryKey(),
  parent: text('parent').notNull(),
  relation: text('relation').notNull(),
  child: text('child').notNull(),
  meta: text('meta').notNull(),
  /** Élève et compte parent concernés : à la validation par l'école, le rattachement est créé. */
  studentId: text('student_id'),
  parentUserId: text('parent_user_id'),
  decision: text('decision'),
});

/** Années scolaires de l'école : toutes sont conservées, une seule est active. */
export const schoolYears = pgTable(
  'school_years',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    start: text('start').notNull(),
    end: text('end').notNull(),
    active: boolean('active').notNull().default(false),
    terms: jsonb('terms')
      .$type<
        { name: string; start: string; end: string; coefficient: number }[]
      >()
      .notNull(),
  },
  (t) => [
    uniqueIndex('school_years_school_label_uq').on(t.schoolId, t.label),
    uniqueIndex('school_years_one_active_uq')
      .on(t.schoolId)
      .where(sql`${t.active}`),
  ],
);

/** Affectation : un enseignant enseigne une matière dans une classe (de la même école, garanti par la base). */
export const assignments = pgTable(
  'assignments',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    teacherId: text('teacher_id').notNull(),
    classId: text('class_id').notNull(),
    subject: text('subject').notNull(),
    year: text('year').notNull(),
    principal: boolean('principal').notNull().default(false),
  },
  (t) => [
    uniqueIndex('assignments_teacher_class_subject_uq').on(
      t.teacherId,
      t.classId,
      t.subject,
    ),
    foreignKey({
      columns: [t.teacherId, t.schoolId],
      foreignColumns: [teachers.id, teachers.schoolId],
      name: 'assignments_teacher_same_school_fk',
    }),
    foreignKey({
      columns: [t.classId, t.schoolId],
      foreignColumns: [classes.id, classes.schoolId],
      name: 'assignments_class_same_school_fk',
    }),
  ],
);
