import { and, eq } from 'drizzle-orm';
import {
  DEFAULT_CONTRACT_ALERT_DAYS,
  DEFAULT_LEAVE_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  type Holiday,
  type LeaveRules,
  type LeaveSettings,
  type PaymentSettings,
  type PayrollSettings,
} from '@sge/shared';
import type { Db } from './db.module.js';
import { settings } from './schema.js';

export interface ReferentSetting {
  /** Compte du référent ; absent pour un référent désigné avant ce lien. */
  userId?: string;
  name: string;
  confirmed: boolean;
}

/** §11.3 — les photos de preuve ne sont vues du parent que si l'école l'autorise. */
export interface PhotoSetting {
  proofVisibleToParents: boolean;
}

/** Ressources humaines : délai d'alerte avant la fin d'un contrat. */
export interface StaffSetting {
  contractAlertDays: number;
}

const DEFAULTS = {
  referent: null as ReferentSetting | null,
  staff: { contractAlertDays: DEFAULT_CONTRACT_ALERT_DAYS } as StaffSetting,
  leave: DEFAULT_LEAVE_SETTINGS as LeaveSettings,
  holidays: [] as Holiday[],
  payroll: { dayDivisor: null } as PayrollSettings,
  payments: DEFAULT_PAYMENT_SETTINGS as PaymentSettings,
  photos: { proofVisibleToParents: false } as PhotoSetting,
};
type Settings = typeof DEFAULTS;

/** Réglages d'un établissement (référent vie scolaire…) : jamais partagés d'une école à l'autre. */
export async function getSetting<K extends keyof Settings>(
  db: Db,
  schoolId: string,
  key: K,
): Promise<Settings[K]> {
  const [row] = await db
    .select()
    .from(settings)
    .where(and(eq(settings.schoolId, schoolId), eq(settings.key, key)));
  return (row ? row.value : DEFAULTS[key]) as Settings[K];
}

export async function setSetting<K extends keyof Settings>(
  db: Db,
  schoolId: string,
  key: K,
  value: Settings[K],
): Promise<void> {
  await db
    .insert(settings)
    .values({ schoolId, key, value })
    .onConflictDoUpdate({
      target: [settings.schoolId, settings.key],
      set: { value },
    });
}

/** Règles de congé d'une école, avec ses jours fériés. */
export async function getLeaveRules(
  db: Db,
  schoolId: string,
): Promise<LeaveRules> {
  const rules = await getSetting(db, schoolId, 'leave');
  return { ...rules, holidays: await getSetting(db, schoolId, 'holidays') };
}
