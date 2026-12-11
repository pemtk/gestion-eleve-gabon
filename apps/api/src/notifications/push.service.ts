import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { DB, type Db } from '../db/db.module.js';
import { pushTokens } from '../db/schema.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100;

/** Envoi de notifications push via l'API Expo (les jetons expirés sont nettoyés). */
@Injectable()
export class PushService {
  private readonly logger = new Logger('Push');
  constructor(@Inject(DB) private readonly db: Db) {}

  async register(userId: string, token: string, platform: string) {
    await this.db
      .insert(pushTokens)
      .values({ token, userId, platform })
      .onConflictDoUpdate({
        target: pushTokens.token,
        set: { userId, platform },
      });
    return { ok: true };
  }

  async unregister(userId: string, token: string) {
    await this.db
      .delete(pushTokens)
      .where(and(eq(pushTokens.token, token), eq(pushTokens.userId, userId)));
    return { ok: true };
  }

  /** Envoie un push à tous les appareils des utilisateurs ; erreurs réseau seulement loguées. */
  async sendToUsers(
    userIds: string[],
    message: { title: string; body: string; data?: Record<string, string> },
  ) {
    const rows = await this.db
      .select({ token: pushTokens.token })
      .from(pushTokens)
      .where(inArray(pushTokens.userId, userIds));
    if (!rows.length) return;
    const tickets: { token: string; status?: string; error?: string }[] = [];
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(
            chunk.map((r) => ({
              to: r.token,
              sound: 'default',
              title: message.title,
              body: message.body,
              data: message.data,
            })),
          ),
        });
        const body = (await res.json()) as {
          data?: { status: string; details?: { error?: string } }[];
        };
        body.data?.forEach((t, j) =>
          tickets.push({
            token: chunk[j].token,
            status: t.status,
            error: t.details?.error,
          }),
        );
      } catch (e) {
        this.logger.warn(`Envoi push impossible : ${(e as Error).message}`);
      }
    }
    const dead = tickets
      .filter((t) => t.error === 'DeviceNotRegistered')
      .map((t) => t.token);
    if (dead.length)
      await this.db.delete(pushTokens).where(inArray(pushTokens.token, dead));
  }
}
