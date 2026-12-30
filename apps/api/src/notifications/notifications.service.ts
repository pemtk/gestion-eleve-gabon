import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import {
  NOTICE_ICONS,
  renderNotice,
  type NoticeKind,
  type NoticeParams,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import { alertPrefs, notifications, users } from '../db/schema.js';
import { PushService } from './push.service.js';

/** Préférences d'alerte du parent (§5.4) : a1 échéance 24 h, a2 inactivité 3 j, a3 absence, a4 note. */
export type AlertPref = 'a1' | 'a2' | 'a3' | 'a4';

export interface Notice {
  /** Modèle du message : le texte est rendu dans la langue de chaque destinataire (français ou sango). */
  kind: NoticeKind;
  params: NoticeParams;
  /** Chemin in-app ouvert au toucher (écran de détail), vide si aucun. */
  target?: string;
  /** Préférence associée : les destinataires qui l'ont désactivée ne sont pas notifiés. */
  pref?: AlertPref;
  /** Clé d'unicité métier : le même événement ne notifie pas deux fois la même personne. */
  dedupe?: string;
}

/** Brique centrale : crée les notifications in-app et déclenche le push correspondant. */
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly push: PushService,
  ) {}

  /** Notifie chaque destinataire (dédoublonné, préférences respectées, un seul tir par `dedupe`) ; renvoie les comptes prévenus. */
  async notify(
    userIds: (string | null | undefined)[],
    notice: Notice,
  ): Promise<string[]> {
    let ids = [...new Set(userIds.filter((x): x is string => !!x))];
    if (!ids.length) return [];
    if (notice.pref) {
      const off = new Set(
        (
          await this.db
            .select({ userId: alertPrefs.userId })
            .from(alertPrefs)
            .where(
              and(
                inArray(alertPrefs.userId, ids),
                eq(alertPrefs.id, notice.pref),
                eq(alertPrefs.on, false),
              ),
            )
        ).map((r) => r.userId),
      );
      ids = ids.filter((id) => !off.has(id));
      if (!ids.length) return [];
    }
    // Langue de chaque destinataire : le texte (et le push) suit sa préférence.
    const locales = new Map(
      (
        await this.db
          .select({ id: users.id, locale: users.locale })
          .from(users)
          .where(inArray(users.id, ids))
      ).map((u) => [u.id, u.locale]),
    );
    const inserted = await this.db
      .insert(notifications)
      .values(
        ids.map((userId) => ({
          id: randomUUID(),
          userId,
          icon: NOTICE_ICONS[notice.kind],
          text: renderNotice(notice.kind, locales.get(userId), notice.params),
          kind: notice.kind,
          target: notice.target ?? '',
          dedupe: notice.dedupe ? `${notice.dedupe}:${userId}` : null,
        })),
      )
      .onConflictDoNothing()
      .returning({ userId: notifications.userId });
    const reached = inserted.map((r) => r.userId);
    // Push : un envoi par langue, pour que la bannière lue sur le téléphone soit dans la bonne langue.
    const byLocale = new Map<string, string[]>();
    for (const userId of reached) {
      const locale = locales.get(userId) ?? 'fr';
      byLocale.set(locale, [...(byLocale.get(locale) ?? []), userId]);
    }
    await Promise.all(
      [...byLocale].map(([locale, group]) =>
        this.push
          .sendToUsers(group, {
            title: 'Scovia',
            body: renderNotice(notice.kind, locale, notice.params),
            data: notice.target ? { target: notice.target } : undefined,
          })
          .catch(() => undefined),
      ),
    );
    return reached;
  }
}
