import { Controller, Get, Inject, Post } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { notificationReads, notifications } from '../db/schema.js';

const DAY_MS = 86_400_000;
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Libellé relatif lisible : « Aujourd’hui, 10:05 », « Hier » ou « 12 nov. ». */
const when = (d: Date, now = new Date()) => {
  if (sameDay(d, now))
    return `Aujourd’hui, ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  if (sameDay(d, new Date(now.getTime() - DAY_MS))) return 'Hier';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

/** Notifications réelles de l'utilisateur (élève, parent ou enseignant mobile). */
@Roles('eleve', 'parent', 'enseignant')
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
      when: when(n.createdAt),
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
