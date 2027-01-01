import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { HIRED, staffInputSchema, type HireInput } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../accounts/accounts.service.js';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  files,
  jobApplicationDocuments,
  jobApplications,
  staffDocuments,
} from '../db/schema.js';
import type { StaffScope } from '../staff/staff-access.service.js';
import { StaffRecordsService } from '../staff/staff-records.service.js';
import { JobApplicationsService } from './job-applications.service.js';

/** Embauche : la candidature retenue devient un dossier du personnel, avec ses pièces. Le contrat s'ajoute ensuite. */
@Injectable()
export class HiringService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly applications: JobApplicationsService,
    private readonly records: StaffRecordsService,
  ) {}

  hire(user: AuthUser, scope: StaffScope, id: string, input: HireInput) {
    return this.db.transaction(async (tx) => {
      const application = await this.applications.lockPending(
        tx,
        scope.schoolId,
        id,
      );
      if (application.status !== 'Retenue')
        throw new ConflictException(
          'Retenez d’abord cette candidature avant d’embaucher la personne.',
        );
      const { firstName, lastName, phone, email } = application;
      const member = await this.records.create(
        user,
        scope,
        staffInputSchema.parse({ ...input, firstName, lastName, phone, email }),
        tx,
      );
      await this.moveDocuments(tx, id, scope.schoolId, member.id);
      await tx
        .update(jobApplications)
        .set({
          status: HIRED,
          staffId: member.id,
          decidedBy: user.sub,
          decidedAt: new Date(),
        })
        .where(eq(jobApplications.id, id));
      return { staffId: member.id, number: member.number };
    });
  }

  /** Les pièces changent de dossier : leurs droits de lecture deviennent ceux du dossier du personnel. */
  private async moveDocuments(
    tx: Executor,
    applicationId: string,
    schoolId: string,
    staffId: string,
  ) {
    const moved = await tx
      .delete(jobApplicationDocuments)
      .where(eq(jobApplicationDocuments.applicationId, applicationId))
      .returning();
    for (const { category, label, fileId } of moved) {
      const id = randomUUID();
      await tx
        .insert(staffDocuments)
        .values({ id, schoolId, staffId, category, label, fileId });
      await tx
        .update(files)
        .set({ refType: 'staff-document', refId: id })
        .where(eq(files.id, fileId));
    }
  }
}
