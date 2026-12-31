import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import type {
  applicationDocumentSchema,
  interviewInputSchema,
  interviewResultSchema,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  jobApplicationDocuments,
  jobApplications,
  jobInterviews,
} from '../db/schema.js';
import { FilesService } from '../files/files.service.js';
import { JobApplicationsService } from './job-applications.service.js';

/** Contenu d'une candidature : entretiens et pièces jointes. */
@Injectable()
export class ApplicationFileService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly applications: JobApplicationsService,
    private readonly files: FilesService,
  ) {}

  /** Prévoir un entretien fait avancer la candidature à cette étape. */
  async planInterview(
    schoolId: string,
    applicationId: string,
    input: z.infer<typeof interviewInputSchema>,
  ) {
    const id = randomUUID();
    await this.db.transaction(async (tx) => {
      const { status } = await this.applications.lockPending(
        tx,
        schoolId,
        applicationId,
      );
      if (status === 'Refusée' || status === 'Désistement')
        throw new ConflictException(
          'Rouvrez la candidature avant de prévoir un entretien.',
        );
      await tx
        .insert(jobInterviews)
        .values({ ...input, id, schoolId, applicationId });
      if (status === 'Reçue' || status === 'Présélectionnée')
        await tx
          .update(jobApplications)
          .set({ status: 'Entretien' })
          .where(eq(jobApplications.id, applicationId));
    });
    return { id };
  }

  async rateInterview(
    schoolId: string,
    id: string,
    result: z.infer<typeof interviewResultSchema>,
  ) {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(jobInterviews)
        .set(result)
        .where(
          and(eq(jobInterviews.id, id), eq(jobInterviews.schoolId, schoolId)),
        )
        .returning({ applicationId: jobInterviews.applicationId });
      if (!row) throw new NotFoundException('Entretien introuvable.');
      await this.applications.lockPending(tx, schoolId, row.applicationId);
    });
  }

  /** Seul un entretien pas encore évalué s'annule. */
  async cancelInterview(schoolId: string, id: string) {
    const [row] = await this.db
      .delete(jobInterviews)
      .where(
        and(
          eq(jobInterviews.id, id),
          eq(jobInterviews.schoolId, schoolId),
          isNull(jobInterviews.rating),
        ),
      )
      .returning({ id: jobInterviews.id });
    if (!row)
      throw new NotFoundException('Entretien introuvable ou déjà évalué.');
  }

  async addDocument(
    user: AuthUser,
    schoolId: string,
    applicationId: string,
    { category, label, fileId }: z.infer<typeof applicationDocumentSchema>,
  ) {
    const id = randomUUID();
    await this.db.transaction(async (tx) => {
      await this.applications.lockPending(tx, schoolId, applicationId);
      await this.files.attach(
        tx,
        user,
        fileId,
        'staff',
        'job-application',
        applicationId,
        schoolId,
      );
      await tx.insert(jobApplicationDocuments).values({
        id,
        schoolId,
        applicationId,
        category,
        label: label || category,
        fileId,
      });
    });
    return { id };
  }

  async removeDocument(schoolId: string, id: string) {
    const [row] = await this.db
      .delete(jobApplicationDocuments)
      .where(
        and(
          eq(jobApplicationDocuments.id, id),
          eq(jobApplicationDocuments.schoolId, schoolId),
        ),
      )
      .returning({ fileId: jobApplicationDocuments.fileId });
    if (!row) throw new NotFoundException('Document introuvable.');
    await this.files.remove(row.fileId);
  }
}
