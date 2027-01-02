/**
 * Schéma de la base, regroupé par domaine (un fichier chacun) ; ce fichier les réunit pour le reste du code
 * (`import { users } from '../db/schema.js'`) et pour drizzle-kit (migrations).
 */
export * from './schema/accounts.js';
export * from './schema/school.js';
export * from './schema/learning.js';
export * from './schema/messaging.js';
export * from './schema/platform.js';
export * from './schema/academics.js';
export * from './schema/school-life.js';
export * from './schema/timetable.js';
export * from './schema/staff.js';
export * from './schema/school-access.js';
export * from './schema/staff-time.js';
export * from './schema/payroll.js';
export * from './schema/salary-payments.js';
export * from './schema/recruitment.js';
export * from './schema/branding.js';
export * from './schema/licensing.js';
export * from './schema/fees.js';
