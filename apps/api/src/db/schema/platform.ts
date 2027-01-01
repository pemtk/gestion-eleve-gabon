import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { users } from './accounts.js';

/* ============================== Agent, partenaire, administration ============================== */
/** Une organisation est une école, un diocèse ou un réseau ; une école est aussi le « tenant » de toutes les données scolaires. */
export const organizations = pgTable('organizations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  plan: text('plan').notNull(),
  parentId: text('parent_id'),
  /** Pays (code ISO « GA », « CF »…) : indicatif téléphonique et liste des régions. */
  country: text('country').notNull().default('GA'),
  /** Région et niveau (écoles) : indicateurs par région du partenaire. */
  province: text('province'),
  level: text('level'),
});

export const orgSubscriptions = pgTable('org_subscriptions', {
  orgId: text('org_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull(),
  period: text('period').notNull().default('annuelle'),
  active: boolean('active').notNull().default(true),
  /** Essai gratuit en cours : à sa fin, l'école passe en consultation seule. */
  trial: boolean('trial').notNull().default(false),
  /** Dernier jour couvert (essai ou dernier paiement), AAAA-MM-JJ ; null = pas d'échéance enregistrée. */
  endsOn: text('ends_on'),
  /** Formule demandée par l'établissement, en attente de validation. */
  requestedPlan: text('requested_plan'),
});

/** Paiements d'abonnement enregistrés par l'administrateur : chacun prolonge la période couverte. */
export const subscriptionPayments = pgTable(
  'subscription_payments',
  {
    id: text('id').primaryKey(),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
    method: text('method').notNull(),
    reference: text('reference').notNull().default(''),
    paidOn: text('paid_on').notNull(),
    /** Période couverte par ce paiement (jours inclus). */
    coversFrom: text('covers_from').notNull(),
    coversTo: text('covers_to').notNull(),
    recordedBy: text('recorded_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('subscription_payments_org_idx').on(t.orgId, t.paidOn)],
);

/** Périmètre d'un agent : les établissements dont il a la charge. */
export const userScopes = pgTable(
  'user_scopes',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.orgId] })],
);

export const institutionalUsers = pgTable('institutional_users', {
  id: serial('id').primaryKey(),
  /** Compte de l'agent ou du partenaire ; null pour les lignes historiques sans compte. */
  userId: text('user_id')
    .references(() => users.id, { onDelete: 'set null' })
    .unique(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  /** Pays du périmètre : un agent ou un partenaire ne voit que les écoles de ces pays (un réseau diocésain peut être transfrontalier). */
  countries: text('countries').array().notNull().default(['GA']),
  /** Régions autorisées du partenaire (tous pays confondus) ; null = toutes les régions des pays du périmètre. Sans objet pour un agent. */
  provinces: text('provinces').array(),
  /** Réseaux autorisés du partenaire : écoles rattachées à ces organisations (diocèses, réseaux) ; null = pas de restriction réseau. Sans objet pour un agent. */
  networks: text('networks').array(),
  status: text('status').notNull(),
});

/** Incidents techniques, ouverts par la plateforme elle-même (panne de l'opérateur SMS, tâche planifiée en échec…). */
export const incidents = pgTable('incidents', {
  id: text('id').primaryKey(),
  /** Nature de la panne : un seul incident ouvert par nature. */
  key: text('key'),
  openedAt: timestamp('opened_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  occurrences: integer('occurrences').notNull().default(1),
  icon: text('icon').notNull(),
  title: text('title').notNull(),
  when: text('when').notNull(),
  tone: text('tone').notNull(),
  status: text('status').notNull(),
  meta: text('meta').notNull(),
  description: text('description').notNull(),
  table: jsonb('table').$type<string[][]>().notNull(),
  action: text('action').notNull(),
  actionIcon: text('action_icon').notNull(),
});

export const visitReports = pgTable('visit_reports', {
  schoolId: text('school_id')
    .notNull()
    .references(() => organizations.id),
  id: serial('id').primaryKey(),
  school: text('school').notNull(),
  date: text('date').notNull(),
  text: text('text').notNull(),
  visibleToSchool: boolean('visible_to_school').notNull().default(false),
  attachmentFileId: text('attachment_file_id'),
});
