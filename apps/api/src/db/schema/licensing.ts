import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { LicensePayload } from '@sge/shared';
import { users } from './accounts.js';

/* ============================== Licences ============================== */
/** Cette installation (une seule ligne) : son identifiant et la licence en place. Sans objet sur la plateforme hébergée. */
export const installation = pgTable('installation', {
  key: text('key').primaryKey(),
  installationId: text('installation_id').notNull(),
  licenseCode: text('license_code'),
  /** Heure la plus avancée déjà vue : reculer l'horloge du serveur ne prolonge pas une licence. */
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Registre de l'éditeur : licences émises. Aucune donnée de personnel ni de paie n'y arrive. */
export const licenses = pgTable(
  'licenses',
  {
    id: text('id').primaryKey(),
    installationId: text('installation_id').notNull(),
    payload: jsonb('payload').$type<LicensePayload>().notNull(),
    code: text('code').notNull(),
    decision: text('decision').notNull().default('Active'),
    /** Ordre d'émission : la dernière licence d'une installation remplace les précédentes. */
    number: integer('number').notNull().generatedAlwaysAsIdentity(),
    issuedBy: text('issued_by').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [index('licenses_installation_idx').on(t.installationId, t.number)],
);
