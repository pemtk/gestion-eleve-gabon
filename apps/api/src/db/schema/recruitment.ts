import {
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { files, users } from './accounts.js';
import { organizations } from './platform.js';
import { campuses, departments, staff } from './staff.js';

/* ============================== Recrutement ============================== */
const schoolId = () =>
  text('school_id')
    .notNull()
    .references(() => organizations.id);
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** Poste à pourvoir. Un poste fermé garde ses candidatures. */
export const jobOpenings = pgTable(
  'job_openings',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    campusId: text('campus_id'),
    departmentId: text('department_id'),
    positions: integer('positions').notNull().default(1),
    closesOn: date('closes_on', { mode: 'string' }),
    description: text('description').notNull().default(''),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('job_openings_id_school_uq').on(t.id, t.schoolId),
    index('job_openings_school_idx').on(t.schoolId),
    foreignKey({
      columns: [t.campusId, t.schoolId],
      foreignColumns: [campuses.id, campuses.schoolId],
      name: 'job_openings_campus_same_school_fk',
    }),
    foreignKey({
      columns: [t.departmentId, t.schoolId],
      foreignColumns: [departments.id, departments.schoolId],
      name: 'job_openings_department_same_school_fk',
    }),
  ],
);

/** Candidature d'une personne à un poste, ou spontanée. Embauchée, elle mène à son dossier du personnel. */
export const jobApplications = pgTable(
  'job_applications',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    openingId: text('opening_id'),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    source: text('source').notNull().default(''),
    note: text('note').notNull().default(''),
    receivedOn: date('received_on', { mode: 'string' }).notNull(),
    status: text('status').notNull().default('Reçue'),
    decisionNote: text('decision_note').notNull().default(''),
    decidedBy: text('decided_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    staffId: text('staff_id').unique(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('job_applications_id_school_uq').on(t.id, t.schoolId),
    index('job_applications_school_idx').on(t.schoolId, t.status),
    // Une personne ne postule qu'une fois au même poste (reconnue à son téléphone).
    uniqueIndex('job_applications_opening_phone_uq')
      .on(t.openingId, t.phone)
      .where(sql`${t.phone} <> ''`),
    foreignKey({
      columns: [t.openingId, t.schoolId],
      foreignColumns: [jobOpenings.id, jobOpenings.schoolId],
      name: 'job_applications_opening_same_school_fk',
    }),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'job_applications_staff_same_school_fk',
    }),
  ],
);

/** Entretien prévu, puis évalué (note de 1 à 5 et résumé). */
export const jobInterviews = pgTable(
  'job_interviews',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    applicationId: text('application_id').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    time: text('time').notNull(),
    place: text('place').notNull().default(''),
    interviewers: text('interviewers').notNull().default(''),
    rating: integer('rating'),
    summary: text('summary').notNull().default(''),
    createdAt: createdAt(),
  },
  (t) => [
    index('job_interviews_application_idx').on(t.applicationId),
    index('job_interviews_date_idx').on(t.date),
    foreignKey({
      columns: [t.applicationId, t.schoolId],
      foreignColumns: [jobApplications.id, jobApplications.schoolId],
      name: 'job_interviews_application_same_school_fk',
    }).onDelete('cascade'),
  ],
);

/** Pièces d'une candidature (CV, diplômes) : à l'embauche, elles passent dans le dossier du personnel. */
export const jobApplicationDocuments = pgTable(
  'job_application_documents',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    applicationId: text('application_id').notNull(),
    category: text('category').notNull(),
    label: text('label').notNull(),
    fileId: text('file_id')
      .notNull()
      .unique()
      .references(() => files.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('job_application_documents_application_idx').on(t.applicationId),
    foreignKey({
      columns: [t.applicationId, t.schoolId],
      foreignColumns: [jobApplications.id, jobApplications.schoolId],
      name: 'job_application_documents_application_same_school_fk',
    }).onDelete('cascade'),
  ],
);
