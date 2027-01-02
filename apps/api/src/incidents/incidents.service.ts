import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DB, type Db } from '../db/db.module.js';
import { incidents } from '../db/schema.js';
import { dateTimeLabel, whenLabel } from '../notifications/when-label.js';

/** Pannes que la plateforme sait détecter elle-même. */
const KINDS = {
  sms: {
    icon: 'message-square-warning',
    title: 'Les SMS ne partent plus',
    description:
      'L’opérateur refuse ou ne répond pas. Les codes de connexion et les invitations n’arrivent pas : vérifiez le crédit, les identifiants et l’état du service chez l’opérateur. L’incident se ferme seul dès qu’un SMS repart.',
  },
  rappels: {
    icon: 'bell-off',
    title: 'Les rappels automatiques ont échoué',
    description:
      'Le calcul des rappels (tâches à rendre, élèves inactifs) s’est arrêté sur une erreur. Le détail est dans le journal du serveur. L’incident se ferme seul au prochain passage réussi.',
  },
} as const;
export type IncidentKind = keyof typeof KINDS;

const RESOLVED = { status: 'Résolu', tone: 'hi' };

/** Incidents techniques : ouverts à la première panne, comptés tant qu'elle dure, fermés au retour à la normale ou par l'administrateur. */
@Injectable()
export class IncidentsService {
  private readonly logger = new Logger('Incidents');
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Une panne de plus : ouvre l'incident, ou le met à jour s'il l'est déjà. N'échoue jamais (appelé depuis une erreur). */
  async report(key: IncidentKind): Promise<void> {
    try {
      const [open] = await this.db
        .update(incidents)
        .set({
          occurrences: sql`${incidents.occurrences} + 1`,
          lastSeenAt: new Date(),
        })
        .where(this.openOf(key))
        .returning({ id: incidents.id });
      if (open) return;
      await this.db.insert(incidents).values({
        id: randomUUID(),
        key,
        ...KINDS[key],
        tone: 'warn',
        status: 'En cours',
        when: '',
        meta: '',
        table: [],
        action: '',
        actionIcon: '',
      });
    } catch (e) {
      this.logger.error(`Incident ${key} non noté : ${(e as Error).message}`);
    }
  }

  /** Retour à la normale. */
  async resolve(key: IncidentKind): Promise<void> {
    try {
      await this.db.update(incidents).set(RESOLVED).where(this.openOf(key));
    } catch (e) {
      this.logger.error(`Incident ${key} non clos : ${(e as Error).message}`);
    }
  }

  async close(id: string) {
    const [incident] = await this.db
      .update(incidents)
      .set(RESOLVED)
      .where(eq(incidents.id, id))
      .returning();
    return incident;
  }

  async list() {
    const rows = await this.db
      .select()
      .from(incidents)
      .orderBy(desc(incidents.openedAt), incidents.id);
    return rows.map((row) => (row.key ? { ...row, ...this.labels(row) } : row));
  }

  private labels(row: typeof incidents.$inferSelect) {
    const failures =
      row.occurrences > 1 ? `${row.occurrences} échecs` : '1 échec';
    return {
      when: whenLabel(row.openedAt),
      meta: `${failures} · premier le ${dateTimeLabel(row.openedAt)} · dernier le ${dateTimeLabel(row.lastSeenAt)}`,
    };
  }

  private openOf(key: IncidentKind) {
    return and(eq(incidents.key, key), ne(incidents.status, 'Résolu'));
  }
}
