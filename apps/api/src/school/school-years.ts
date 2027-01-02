import { and, eq } from 'drizzle-orm';
import { currentTrimester, openTrimesters, type Trimester } from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import { schoolYears } from '../db/schema.js';

/** Année active de l'école et trimestre en cours. Sans année active, les notes sont rangées sous une année vide, reprise à l'activation. */
export async function currentPeriod(
  db: Executor,
  schoolId: string,
): Promise<{ year: string; trimester: Trimester; open: Trimester[] }> {
  const [active] = await db
    .select()
    .from(schoolYears)
    .where(
      and(eq(schoolYears.schoolId, schoolId), eq(schoolYears.active, true)),
    );
  return {
    year: active?.label ?? '',
    trimester: currentTrimester(active?.terms ?? []),
    open: openTrimesters(active?.terms ?? []),
  };
}
