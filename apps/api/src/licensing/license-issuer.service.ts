import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import {
  licenseState,
  todayIso,
  type IssuedLicense,
  type LicenseDecision,
  type LicenseInput,
  type LicensePayload,
  type LicenseRegister,
} from '@sge/shared';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { licenses } from '../db/schema.js';
import { readPrivateKey, signLicense } from './license-code.js';

/** Côté éditeur : signe les licences et tient leur registre. La clé privée reste dans l'environnement du serveur. */
@Injectable()
export class LicenseIssuerService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async register(): Promise<LicenseRegister> {
    const rows = await this.db
      .select()
      .from(licenses)
      .orderBy(desc(licenses.number));
    const today = todayIso();
    const seen = new Set<string>();
    return {
      ready: !!process.env.LICENSE_PRIVATE_KEY,
      licenses: rows.map((row): IssuedLicense => {
        const replaced = seen.has(row.installationId);
        seen.add(row.installationId);
        const stopped = row.decision !== 'Active';
        return {
          ...row.payload,
          status: stopped
            ? (row.decision as LicenseDecision)
            : replaced
              ? 'Remplacée'
              : licenseState(row.payload, today).status,
          code: stopped ? null : row.code,
        };
      }),
    };
  }

  /** Émet une licence. La plus récente d'une installation remplace les autres : renouveler, c'est en émettre une nouvelle. */
  async issue(
    user: Pick<AuthUser, 'sub'>,
    input: LicenseInput,
  ): Promise<{ id: string }> {
    const key = process.env.LICENSE_PRIVATE_KEY;
    if (!key)
      throw new ConflictException(
        'La clé de signature n’est pas configurée sur ce serveur (LICENSE_PRIVATE_KEY).',
      );
    const payload: LicensePayload = {
      ...input,
      v: 1,
      id: randomUUID(),
      issuedAt: new Date().toISOString(),
    };
    await this.db.insert(licenses).values({
      id: payload.id,
      installationId: payload.installationId,
      payload,
      code: signLicense(payload, readPrivateKey(key)),
      issuedBy: user.sub,
    });
    return { id: payload.id };
  }

  async decide(id: string, decision: LicenseDecision): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(licenses)
        .where(eq(licenses.id, id))
        .for('update');
      if (!row) throw new NotFoundException('Licence introuvable.');
      if (row.decision === 'Révoquée')
        throw new ConflictException(
          'Une licence révoquée ne se rétablit pas : émettez-en une nouvelle.',
        );
      await tx.update(licenses).set({ decision }).where(eq(licenses.id, id));
    });
  }
}
