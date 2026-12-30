import {
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { users } from './accounts.js';
import { organizations } from './platform.js';
import { campuses } from './staff.js';

/**
 * Accès d'un compte à l'espace établissement. Un compte « établissement » sans ligne ici est la direction d'origine de l'école
 * (tous les droits) ; avec une ligne, il n'a que les droits listés.
 */
export const schoolAccess = pgTable(
  'school_access',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    profile: text('profile').notNull(),
    permissions: text('permissions').array().notNull(),
    /** Limite l'accès au personnel d'un campus ; null = toute l'école. */
    campusId: text('campus_id'),
    /** Accès retiré : le compte ne peut plus se connecter ; il reste pour l'historique et peut être rétabli. */
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('school_access_school_idx').on(t.schoolId),
    foreignKey({
      columns: [t.campusId, t.schoolId],
      foreignColumns: [campuses.id, campuses.schoolId],
      name: 'school_access_campus_same_school_fk',
    }),
  ],
);
