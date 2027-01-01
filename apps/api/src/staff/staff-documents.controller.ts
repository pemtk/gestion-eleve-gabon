import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  documentVisibilitySchema,
  SALARY_DOCUMENT,
  staffDocumentSchema,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { staffDocuments } from '../db/schema.js';
import { FilesService } from '../files/files.service.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { Allow } from '../school/access/school-access.js';
import { StaffAccessService, staffScope } from './staff-access.service.js';

/** Documents d'un dossier du personnel : classement d'un fichier déjà téléversé, et retrait. */
@Roles('etablissement')
@Allow('staff.write')
@Controller('school')
export class StaffDocumentsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly access: StaffAccessService,
    private readonly files: FilesService,
  ) {}

  @Post('staff/:id/documents')
  async add(
    @CurrentUser() user: AuthUser,
    @Param('id') staffId: string,
    @Body({ schema: staffDocumentSchema })
    body: z.infer<typeof staffDocumentSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const scope = staffScope(user);
    if (body.category === SALARY_DOCUMENT && !scope.salary)
      throw new ForbiddenException(
        'Un contrat s’ajoute avec le droit de consulter les salaires.',
      );
    return this.db.transaction(async (tx) => {
      const member = await this.access.lockActive(tx, scope, staffId);
      const id = randomUUID();
      await this.files.attach(
        tx,
        user,
        body.fileId,
        'staff',
        'staff-document',
        id,
        sid,
      );
      const label = body.label || body.category;
      await tx
        .insert(staffDocuments)
        .values({ ...body, label, id, schoolId: sid, staffId });
      await this.access.log(tx, user, member, [
        { label: 'Document ajouté', to: label },
      ]);
      return { id };
    });
  }

  /** Partage un document avec la personne concernée, ou cesse de le partager. */
  @Put('staff-documents/:id/visibility')
  async share(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: documentVisibilitySchema })
    body: z.infer<typeof documentVisibilitySchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const scope = staffScope(user);
    await this.db.transaction(async (tx) => {
      const [doc] = await tx
        .update(staffDocuments)
        .set(body)
        .where(and(eq(staffDocuments.id, id), eq(staffDocuments.schoolId, sid)))
        .returning();
      if (!doc || (doc.category === SALARY_DOCUMENT && !scope.salary))
        throw new NotFoundException('Document introuvable.');
      const member = await this.access.lockActive(tx, scope, doc.staffId);
      await this.access.log(tx, user, member, [
        {
          label: body.visibleToStaff
            ? 'Document partagé avec la personne'
            : 'Document plus partagé',
          to: doc.label,
        },
      ]);
    });
    return { ok: true };
  }

  @Delete('staff-documents/:id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const scope = staffScope(user);
    const fileId = await this.db.transaction(async (tx) => {
      const [doc] = await tx
        .delete(staffDocuments)
        .where(and(eq(staffDocuments.id, id), eq(staffDocuments.schoolId, sid)))
        .returning();
      if (!doc || (doc.category === SALARY_DOCUMENT && !scope.salary))
        throw new NotFoundException('Document introuvable.');
      const member = await this.access.lockActive(tx, scope, doc.staffId);
      await this.access.log(tx, user, member, [
        { label: 'Document retiré', from: doc.label },
      ]);
      return doc.fileId;
    });
    await this.files.remove(fileId);
    return { ok: true };
  }
}
