import { Controller, Get, Inject, Post } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { AllowAnyAccess } from '../school/access/school-access.js';
import { WithoutLicense } from '../licensing/license.guard.js';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { notificationReads, notifications } from '../db/schema.js';
import { whenLabel } from './when-label.js';

/** Notifications réelles de l'utilisateur, sur mobile et dans les espaces web. */
@Roles('eleve', 'parent', 'enseignant', 'personnel', 'etablissement')
@AllowAnyAccess()
@WithoutLicense()
@Controller()
export class NotificationsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get('notifications')
  async list(@CurrentUser() user: AuthUser) {
    const rows = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.sub))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    const read = new Set(
      (
        await this.db
          .select()
          .from(notificationReads)
          .where(eq(notificationReads.userId, user.sub))
      ).map((r) => r.notificationId),
    );
    return rows.map((n) => ({
      id: n.id,
      icon: n.icon,
      text: n.text,
      /** Modèle d'origine : l'application peut jouer l'extrait vocal correspondant (voix enregistrée). */
      kind: n.kind,
      when: whenLabel(n.createdAt),
      target: n.target,
      read: read.has(n.id),
    }));
  }

  @Post('notifications/read-all')
  async readAll(@CurrentUser() user: AuthUser) {
    const rows = (
      await this.db
        .select({ id: notifications.id })
        .from(notifications)
        .where(eq(notifications.userId, user.sub))
    ).map((n) => ({ userId: user.sub, notificationId: n.id }));
    if (rows.length)
      await this.db
        .insert(notificationReads)
        .values(rows)
        .onConflictDoNothing();
    return { ok: true };
  }
}
