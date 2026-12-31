import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { OpeningInput } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { DB, type Db } from '../db/db.module.js';
import { isForeignKeyViolation } from '../db/errors.js';
import { jobOpenings } from '../db/schema.js';

/** Postes à pourvoir : création, modification, fermeture et suppression d'un poste sans candidature. */
@Injectable()
export class JobOpeningsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async create(schoolId: string, input: OpeningInput) {
    const id = randomUUID();
    await this.guarded(() =>
      this.db.insert(jobOpenings).values({ ...input, id, schoolId }),
    );
    return { id };
  }

  update(schoolId: string, id: string, input: OpeningInput) {
    return this.guarded(() => this.change(schoolId, id, input));
  }

  setClosed(schoolId: string, id: string, closed: boolean) {
    return this.change(schoolId, id, { closedAt: closed ? new Date() : null });
  }

  /** Un poste qui a reçu des candidatures se ferme, il ne se supprime pas. */
  async remove(schoolId: string, id: string) {
    try {
      const [row] = await this.db
        .delete(jobOpenings)
        .where(this.of(schoolId, id))
        .returning({ id: jobOpenings.id });
      if (!row) throw new NotFoundException('Poste introuvable.');
    } catch (e) {
      if (isForeignKeyViolation(e))
        throw new ConflictException(
          'Ce poste a des candidatures : fermez-le plutôt.',
        );
      throw e;
    }
  }

  private of(schoolId: string, id: string) {
    return and(eq(jobOpenings.id, id), eq(jobOpenings.schoolId, schoolId));
  }

  private async change(
    schoolId: string,
    id: string,
    values: Partial<typeof jobOpenings.$inferInsert>,
  ) {
    const [row] = await this.db
      .update(jobOpenings)
      .set(values)
      .where(this.of(schoolId, id))
      .returning({ id: jobOpenings.id });
    if (!row) throw new NotFoundException('Poste introuvable.');
  }

  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (isForeignKeyViolation(e))
        throw new BadRequestException('Campus ou département introuvable.');
      throw e;
    }
  }
}
