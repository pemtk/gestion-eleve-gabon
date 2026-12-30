import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { ALERT_PREFS, type NoticeKind } from '@sge/shared';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { alertPrefs, notifications } from '../../db/schema.js';
import { whenLabel } from '../../notifications/when-label.js';

const ALERT_KINDS: NoticeKind[] = [
  'absence',
  'late',
  'grade_parent',
  'task_due_parent',
  'inactive',
];
const prefsSchema = z.array(z.object({ id: z.string(), on: z.boolean() }));

/** Alertes du parent et réglage des types d'alerte reçus (§5.4). */
@Roles('parent')
@Controller('me/parent')
export class ParentAlertsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Préférences d'alerte du parent ; créées avec les valeurs par défaut à la première lecture. */
  private async prefs(userId: string) {
    await this.db
      .insert(alertPrefs)
      .values(ALERT_PREFS.map((a) => ({ ...a, userId })))
      .onConflictDoNothing();
    return this.db
      .select()
      .from(alertPrefs)
      .where(eq(alertPrefs.userId, userId))
      .orderBy(alertPrefs.id);
  }

  /** Dernières alertes réellement reçues, une fois les annonces et les tâches publiées mises à part. */
  private async recent(userId: string) {
    const rows = await this.db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          inArray(notifications.kind, ALERT_KINDS),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(20);
    return rows.map((n) => ({
      id: n.id,
      icon: n.icon,
      text: n.text,
      when: whenLabel(n.createdAt),
      hot: n.kind === 'absence' || n.kind === 'late',
    }));
  }

  @Get('alerts')
  async alerts(@CurrentUser() user: AuthUser) {
    return {
      alerts: await this.recent(user.sub),
      prefs: (await this.prefs(user.sub)).map(({ userId: _u, ...p }) => p),
    };
  }

  @Put('alert-prefs')
  async setPrefs(
    @CurrentUser() user: AuthUser,
    @Body({ schema: prefsSchema }) body: z.infer<typeof prefsSchema>,
  ) {
    await this.prefs(user.sub);
    await this.db.transaction(async (tx) => {
      for (const p of body)
        await tx
          .update(alertPrefs)
          .set({ on: p.on })
          .where(and(eq(alertPrefs.userId, user.sub), eq(alertPrefs.id, p.id)));
    });
    return (await this.prefs(user.sub)).map(({ userId: _u, ...p }) => p);
  }
}
