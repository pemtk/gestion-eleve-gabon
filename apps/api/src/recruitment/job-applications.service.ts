import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  countryByCode,
  HIRED,
  normalizePhone,
  type ApplicationDecision,
  type ApplicationInput,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../accounts/accounts.service.js';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isUniqueViolation } from '../db/errors.js';
import {
  jobApplicationDocuments,
  jobApplications,
  jobOpenings,
  organizations,
} from '../db/schema.js';
import { FilesService } from '../files/files.service.js';

export type ApplicationRecord = typeof jobApplications.$inferSelect;

/** Candidatures : enregistrement, correction, décision et suppression. L'embauche a son propre service. */
@Injectable()
export class JobApplicationsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly files: FilesService,
  ) {}

  async create(schoolId: string, input: ApplicationInput) {
    const id = randomUUID();
    const values = await this.normalized(schoolId, input);
    await this.guarded(() =>
      this.db.transaction(async (tx) => {
        await this.assertOpening(tx, schoolId, input.openingId);
        await tx.insert(jobApplications).values({ ...values, id, schoolId });
      }),
    );
    return { id };
  }

  async update(schoolId: string, id: string, input: ApplicationInput) {
    const values = await this.normalized(schoolId, input);
    await this.guarded(() =>
      this.db.transaction(async (tx) => {
        const before = await this.lockPending(tx, schoolId, id);
        if (input.openingId !== before.openingId)
          await this.assertOpening(tx, schoolId, input.openingId);
        await tx
          .update(jobApplications)
          .set(values)
          .where(eq(jobApplications.id, id));
      }),
    );
  }

  async decide(
    user: AuthUser,
    schoolId: string,
    id: string,
    { status, note }: ApplicationDecision,
  ) {
    await this.db.transaction(async (tx) => {
      const before = await this.lockPending(tx, schoolId, id);
      if (before.status === status)
        throw new ConflictException(
          `Cette candidature est déjà au statut « ${status} ».`,
        );
      await tx
        .update(jobApplications)
        .set({
          status,
          decisionNote: note,
          decidedBy: user.sub,
          decidedAt: new Date(),
        })
        .where(eq(jobApplications.id, id));
    });
  }

  /** Efface la candidature et ses pièces : les données d'une personne non retenue ne se gardent pas sans raison. */
  async remove(schoolId: string, id: string) {
    const attached = await this.db.transaction(async (tx) => {
      await this.lockPending(tx, schoolId, id);
      const documents = await tx
        .delete(jobApplicationDocuments)
        .where(eq(jobApplicationDocuments.applicationId, id))
        .returning({ fileId: jobApplicationDocuments.fileId });
      await tx.delete(jobApplications).where(eq(jobApplications.id, id));
      return documents;
    });
    for (const { fileId } of attached) await this.files.remove(fileId);
  }

  /** Candidature modifiable, verrouillée ; une personne embauchée se suit dans son dossier du personnel. */
  async lockPending(
    ex: Executor,
    schoolId: string,
    id: string,
  ): Promise<ApplicationRecord> {
    const [row] = await ex
      .select()
      .from(jobApplications)
      .where(
        and(eq(jobApplications.id, id), eq(jobApplications.schoolId, schoolId)),
      )
      .for('update');
    if (!row) throw new NotFoundException('Candidature introuvable.');
    if (row.status === HIRED)
      throw new ConflictException(
        'Cette personne est embauchée : la suite se passe dans son dossier du personnel.',
      );
    return row;
  }

  private async assertOpening(
    ex: Executor,
    schoolId: string,
    openingId: string | null,
  ) {
    if (!openingId) return;
    const [opening] = await ex
      .select({ closedAt: jobOpenings.closedAt })
      .from(jobOpenings)
      .where(
        and(eq(jobOpenings.id, openingId), eq(jobOpenings.schoolId, schoolId)),
      );
    if (!opening) throw new NotFoundException('Poste introuvable.');
    if (opening.closedAt) throw new ConflictException('Ce poste est fermé.');
  }

  private async normalized(schoolId: string, input: ApplicationInput) {
    if (!input.phone) return input;
    const [school] = await this.db
      .select({ country: organizations.country })
      .from(organizations)
      .where(eq(organizations.id, schoolId));
    return {
      ...input,
      phone: normalizePhone(input.phone, countryByCode(school?.country).code),
    };
  }

  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException(
          'Une candidature à ce poste existe déjà avec ce numéro.',
        );
      throw e;
    }
  }
}
