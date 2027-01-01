import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { leaveDays, todayIso, type Holiday } from '@sge/shared';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { getSetting, setSetting } from '../../db/settings.js';
import { staffLeaves } from '../../db/schema.js';
import { StaffAccessService } from '../staff-access.service.js';

/** Jours fériés de l'école : lecture, et enregistrement avec mise à jour des congés en cours ou à venir. */
@Injectable()
export class HolidaysService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
  ) {}

  list(schoolId: string): Promise<Holiday[]> {
    return getSetting(this.db, schoolId, 'holidays');
  }

  /**
   * Un jour ajouté est rendu aux congés qui le couvrent, un jour retiré leur est repris.
   * Les congés terminés gardent leur nombre de jours.
   */
  async save(
    user: AuthUser,
    schoolId: string,
    holidays: Holiday[],
  ): Promise<{ adjusted: number }> {
    return this.db.transaction(async (tx) => {
      // Deux enregistrements passent l'un après l'autre : chacun compare avec la liste vraiment en place.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`holidays:${schoolId}`}))`,
      );
      const before = await getSetting(tx, schoolId, 'holidays');
      const { workingDays } = await getSetting(tx, schoolId, 'leave');
      await setSetting(tx, schoolId, 'holidays', holidays);
      const leaves = await tx
        .select()
        .from(staffLeaves)
        .where(
          and(
            eq(staffLeaves.schoolId, schoolId),
            inArray(staffLeaves.status, ['Demandé', 'Vérifié', 'Approuvé']),
            gte(staffLeaves.endDate, todayIso()),
          ),
        )
        .for('update');
      let adjusted = 0;
      for (const leave of leaves) {
        const count = (list: Holiday[]) =>
          leaveDays(leave.startDate, leave.endDate, workingDays, list);
        const change = count(holidays) - count(before);
        if (!change) continue;
        const days = String(Math.max(0, Number(leave.days) + change));
        await tx
          .update(staffLeaves)
          .set({ days })
          .where(eq(staffLeaves.id, leave.id));
        await this.access.log(tx, user, { id: leave.staffId, schoolId }, [
          {
            label: 'Jours de congé recalculés',
            from: String(Number(leave.days)),
            to: days,
            reason: `Jours fériés modifiés (congé du ${leave.startDate} au ${leave.endDate})`,
          },
        ]);
        adjusted += 1;
      }
      return { adjusted };
    });
  }
}
