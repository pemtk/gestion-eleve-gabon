import { Body, Controller, Inject, Param, Put } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { staffPhotoSchema } from '@sge/shared';
import type { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { staff } from '../db/schema.js';
import { FilesService } from '../files/files.service.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { StaffAccessService, staffScope } from './staff-access.service.js';

/** Photo d'un membre du personnel : ajout, remplacement ou retrait. L'ancienne image est supprimée. */
@Roles('etablissement')
@Allow('staff.write')
@Controller('school')
export class StaffPhotoController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly access: StaffAccessService,
    private readonly files: FilesService,
  ) {}

  @Put('staff/:id/photo')
  async save(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: staffPhotoSchema })
    { fileId }: z.infer<typeof staffPhotoSchema>,
  ) {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    const previous = await this.db.transaction(async (tx) => {
      const member = await this.access.lockActive(tx, staffScope(user), id);
      if (fileId)
        await this.files.attach(
          tx,
          user,
          fileId,
          'staff-photo',
          'staff-photo',
          member.id,
          schoolId,
        );
      await tx
        .update(staff)
        .set({ photoFileId: fileId })
        .where(eq(staff.id, member.id));
      if (fileId || member.photoFileId)
        await this.access.log(tx, user, member, [
          { label: fileId ? 'Photo enregistrée' : 'Photo retirée' },
        ]);
      return member.photoFileId;
    });
    if (previous) await this.files.remove(previous);
    return { ok: true };
  }
}
