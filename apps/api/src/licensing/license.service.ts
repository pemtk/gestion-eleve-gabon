import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, eq, lt } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import {
  licenseState,
  type LicensePayload,
  type LicenseState,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import { installation } from '../db/schema.js';
import { appVersion, licensePublicKey } from './edition.js';
import { openLicense } from './license-code.js';

const KEY = 'local';
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Licence de cette installation : lecture, état du jour et mise en place d'un nouveau fichier. Aucun appel à Internet. */
@Injectable()
export class LicenseService {
  private readonly publicKey = licensePublicKey();
  /** Vrai pour l'édition installée chez un client ; faux pour la plateforme hébergée, qui n'a pas de licence. */
  readonly local = this.publicKey !== null;

  constructor(@Inject(DB) private readonly db: Db) {}

  async read(): Promise<{
    installationId: string;
    license: LicensePayload | null;
    state: LicenseState;
  }> {
    const row = await this.row();
    const license = this.open(row.licenseCode);
    return {
      installationId: row.installationId,
      license,
      state: licenseState(license, this.today(row.lastSeenAt), appVersion()),
    };
  }

  async install(code: string): Promise<LicensePayload> {
    const next = this.open(code);
    if (!next)
      throw new BadRequestException(
        'Licence refusée : ce fichier est abîmé ou ne vient pas de l’éditeur.',
      );
    const row = await this.row();
    if (next.installationId !== row.installationId)
      throw new BadRequestException(
        'Cette licence est faite pour une autre installation.',
      );
    const current = this.open(row.licenseCode);
    if (current?.id === next.id)
      throw new ConflictException('Cette licence est déjà en place.');
    if (current && next.issuedAt < current.issuedAt)
      throw new ConflictException(
        'Une licence plus récente est déjà en place.',
      );
    const now = new Date();
    if (now.getTime() < Date.parse(next.issuedAt) - DAY_MS)
      throw new BadRequestException(
        'L’horloge du serveur retarde : mettez-la à l’heure, puis recommencez.',
      );
    // Une licence plus récente repart de l'heure réelle : une horloge un temps en avance ne bloque pas pour toujours.
    await this.db
      .update(installation)
      .set({ licenseCode: code, lastSeenAt: now })
      .where(eq(installation.key, KEY));
    return next;
  }

  private open(code: string | null): LicensePayload | null {
    return code && this.publicKey ? openLicense(code, this.publicKey) : null;
  }

  private today(lastSeenAt: Date): string {
    return new Date(Math.max(Date.now(), lastSeenAt.getTime()))
      .toISOString()
      .slice(0, 10);
  }

  /** Ligne de l'installation, créée à la première lecture avec un identifiant tiré au hasard. */
  private async row() {
    const find = () =>
      this.db.select().from(installation).where(eq(installation.key, KEY));
    let [row] = await find();
    if (!row) {
      await this.db
        .insert(installation)
        .values({ key: KEY, installationId: randomUUID() })
        .onConflictDoNothing();
      [row] = await find();
    }
    const anHourAgo = new Date(Date.now() - HOUR_MS);
    if (row!.lastSeenAt < anHourAgo)
      await this.db
        .update(installation)
        .set({ lastSeenAt: new Date() })
        .where(
          and(
            eq(installation.key, KEY),
            lt(installation.lastSeenAt, anHourAgo),
          ),
        );
    return row!;
  }
}
