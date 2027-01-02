import { eq } from 'drizzle-orm';
import {
  isSuspended,
  openFeatures,
  subscriptionStatus,
  type Plan,
  type SubscriptionPeriod,
} from '@sge/shared';
import type { Db } from './db.module.js';
import { organizations, orgSubscriptions } from './schema.js';

export interface Subscription {
  plan: Plan;
  /** Consultation seule : abonnement suspendu ou essai terminé. */
  suspended: boolean;
  /** « Actif », « Essai · 12 j », « Essai terminé », « À renouveler » ou « Suspendu ». */
  status: string;
  /** Dernier jour couvert (AAAA-MM-JJ). */
  endsOn: string | null;
  requestedPlan: Plan | null;
  /** Fonctions ouvertes (l'essai ouvre celles de la formule Standard). */
  features: ReturnType<typeof openFeatures>;
}

const NO_SUBSCRIPTION: SubscriptionPeriod = {
  active: false,
  trial: false,
  endsOn: null,
};

/** Abonnement d'un établissement (une ligne par organisation). */
export async function getSubscription(
  db: Db,
  schoolId: string,
): Promise<Subscription> {
  const [row] = await db
    .select()
    .from(orgSubscriptions)
    .where(eq(orgSubscriptions.orgId, schoolId));
  const period = row ?? NO_SUBSCRIPTION;
  const plan = (row?.plan ?? 'Essentiel') as Plan;
  return {
    plan,
    features: openFeatures(plan, period.trial),
    suspended: isSuspended(period),
    status: subscriptionStatus(period),
    endsOn: period.endsOn,
    requestedPlan: (row?.requestedPlan as Plan | null) ?? null,
  };
}

const frenchDate = (day: string | null) =>
  day ? day.split('-').reverse().join('/') : '';

/** Organisations avec l'état de leur abonnement, calculé à la date du jour (jamais recopié en base). */
export async function organizationsWithStatus(db: Db) {
  const rows = await db
    .select({ o: organizations, s: orgSubscriptions })
    .from(organizations)
    .leftJoin(orgSubscriptions, eq(orgSubscriptions.orgId, organizations.id))
    .orderBy(organizations.id);
  return rows.map(({ o, s }) => ({
    ...o,
    status: subscriptionStatus(s ?? NO_SUBSCRIPTION),
    due: frenchDate(s?.endsOn ?? null),
  }));
}

export async function setRequestedPlan(
  db: Db,
  schoolId: string,
  plan: Plan | null,
) {
  await db
    .update(orgSubscriptions)
    .set({ requestedPlan: plan })
    .where(eq(orgSubscriptions.orgId, schoolId));
}

export async function schoolName(db: Db, schoolId: string): Promise<string> {
  const [o] = await db
    .select({ name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, schoolId));
  return o?.name ?? '';
}
