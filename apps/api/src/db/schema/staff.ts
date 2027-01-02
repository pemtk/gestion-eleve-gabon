import { sql } from 'drizzle-orm';
import type { StaffChangeRequest } from '@sge/shared';
import {
  boolean,
  date,
  foreignKey,
  index,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  type PgTableExtraConfigValue,
} from 'drizzle-orm/pg-core';
import { files, users } from './accounts.js';
import { organizations } from './platform.js';
import { teachers } from './school.js';

/* ============================== Ressources humaines ============================== */
const schoolId = () =>
  text('school_id')
    .notNull()
    .references(() => organizations.id);
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** Site d'un établissement (une école peut en avoir plusieurs). */
export const campuses = pgTable(
  'campuses',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    name: text('name').notNull(),
    city: text('city').notNull().default(''),
    address: text('address').notNull().default(''),
    phone: text('phone').notNull().default(''),
    /** Responsable du campus (membre du personnel de la même école) ; retiré à son départ. */
    managerId: text('manager_id'),
  },
  // Type écrit : campus et personnel se désignent l'un l'autre.
  (t): PgTableExtraConfigValue[] => [
    uniqueIndex('campuses_school_name_uq').on(t.schoolId, t.name),
    unique('campuses_id_school_uq').on(t.id, t.schoolId),
    foreignKey({
      columns: [t.managerId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'campuses_manager_same_school_fk',
    }),
  ],
);

export const departments = pgTable(
  'departments',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    name: text('name').notNull(),
  },
  (t) => [
    uniqueIndex('departments_school_name_uq').on(t.schoolId, t.name),
    unique('departments_id_school_uq').on(t.id, t.schoolId),
  ],
);

/** Dossier d'un membre du personnel. Archivé au départ, jamais supprimé. Aucun montant ici : la rémunération est dans le contrat. */
export const staff = pgTable(
  'staff',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    /** Matricule, unique dans l'école. */
    number: text('number').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    birthDate: date('birth_date', { mode: 'string' }),
    nationality: text('nationality').notNull().default(''),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    emergencyName: text('emergency_name').notNull().default(''),
    emergencyPhone: text('emergency_phone').notNull().default(''),
    category: text('category').notNull(),
    jobTitle: text('job_title').notNull(),
    status: text('status').notNull().default('Actif'),
    hiredOn: date('hired_on', { mode: 'string' }),
    campusId: text('campus_id'),
    departmentId: text('department_id'),
    /** Responsable hiérarchique (un autre membre du personnel de la même école). */
    managerId: text('manager_id'),
    /** Compte enseignant correspondant, s'il en a un. */
    teacherId: text('teacher_id').unique(),
    /** Compte qui ouvre « Mon dossier », posé seulement par l'école. Vide = pas d'accès. */
    userId: text('user_id')
      .unique()
      .references(() => users.id, { onDelete: 'set null' }),
    photoFileId: text('photo_file_id').references(() => files.id, {
      onDelete: 'set null',
    }),
    leftOn: date('left_on', { mode: 'string' }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('staff_school_number_uq').on(t.schoolId, t.number),
    unique('staff_id_school_uq').on(t.id, t.schoolId),
    index('staff_school_name_idx').on(t.schoolId, t.lastName, t.firstName),
    // Campus, département, responsable et enseignant appartiennent forcément à la même école (garanti par la base).
    foreignKey({
      columns: [t.campusId, t.schoolId],
      foreignColumns: [campuses.id, campuses.schoolId],
      name: 'staff_campus_same_school_fk',
    }),
    foreignKey({
      columns: [t.departmentId, t.schoolId],
      foreignColumns: [departments.id, departments.schoolId],
      name: 'staff_department_same_school_fk',
    }),
    foreignKey({
      columns: [t.managerId, t.schoolId],
      foreignColumns: [t.id, t.schoolId],
      name: 'staff_manager_same_school_fk',
    }),
    foreignKey({
      columns: [t.teacherId, t.schoolId],
      foreignColumns: [teachers.id, teachers.schoolId],
      name: 'staff_teacher_same_school_fk',
    }),
  ],
);

/** Contrat de travail. Son état (en cours, expiré…) se calcule d'après ses dates ; les montants sont des décimaux exacts. */
export const staffContracts = pgTable(
  'staff_contracts',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    reference: text('reference').notNull(),
    type: text('type').notNull(),
    signedOn: date('signed_on', { mode: 'string' }),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }),
    payMode: text('pay_mode').notNull(),
    baseSalary: numeric('base_salary', { precision: 14, scale: 2 }),
    hourlyRate: numeric('hourly_rate', { precision: 14, scale: 2 }),
    conditions: text('conditions').notNull().default(''),
    terminatedOn: date('terminated_on', { mode: 'string' }),
    endReason: text('end_reason'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('staff_contracts_school_reference_uq').on(
      t.schoolId,
      t.reference,
    ),
    index('staff_contracts_staff_idx').on(t.staffId),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_contracts_staff_same_school_fk',
    }),
  ],
);

/** Historique du dossier (poste, campus, contrat, départ…) : en ajout seul, sans aucun montant. */
export const staffEvents = pgTable(
  'staff_events',
  {
    id: serial('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    at: timestamp('at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    label: text('label').notNull(),
    from: text('from_value'),
    to: text('to_value'),
    reason: text('reason'),
    authorId: text('author_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    index('staff_events_staff_idx').on(t.staffId, t.id),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_events_staff_same_school_fk',
    }),
  ],
);

export const staffDocuments = pgTable(
  'staff_documents',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    category: text('category').notNull(),
    label: text('label').notNull(),
    fileId: text('file_id')
      .notNull()
      .unique()
      .references(() => files.id),
    /** Partagé avec la personne concernée, dans « Mon dossier ». */
    visibleToStaff: boolean('visible_to_staff').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('staff_documents_staff_idx').on(t.staffId),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_documents_staff_same_school_fk',
    }),
  ],
);

/** Où verser le salaire d'une personne. À part du dossier : seul le droit « coordonnées bancaires » y donne accès. */
export const staffBankDetails = pgTable(
  'staff_bank_details',
  {
    staffId: text('staff_id').primaryKey(),
    schoolId: schoolId(),
    kind: text('kind').notNull(),
    institution: text('institution').notNull(),
    holder: text('holder').notNull(),
    number: text('number').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_bank_details_staff_same_school_fk',
    }),
  ],
);

/** Modification de coordonnées demandée par la personne elle-même : rien ne change avant l'accord de l'école. */
export const staffChangeRequests = pgTable(
  'staff_change_requests',
  {
    id: text('id').primaryKey(),
    schoolId: schoolId(),
    staffId: text('staff_id').notNull(),
    changes: jsonb('changes').$type<StaffChangeRequest['changes']>().notNull(),
    status: text('status').notNull().default('Demandé'),
    note: text('note').notNull().default(''),
    createdAt: createdAt(),
    decidedBy: text('decided_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [
    index('staff_change_requests_school_idx').on(t.schoolId, t.status),
    // Une seule demande en attente par personne.
    uniqueIndex('staff_change_requests_pending_uq')
      .on(t.staffId)
      .where(sql`${t.status} = 'Demandé'`),
    foreignKey({
      columns: [t.staffId, t.schoolId],
      foreignColumns: [staff.id, staff.schoolId],
      name: 'staff_change_requests_staff_same_school_fk',
    }),
  ],
);
