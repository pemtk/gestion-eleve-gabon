import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { teacherDepartureSchema, teacherUpdateSchema } from '@sge/shared';
import type { z } from 'zod';
import { AccountLifecycleService } from '../../accounts/account-lifecycle.service.js';
import {
  AccountsService,
  type Executor,
} from '../../accounts/accounts.service.js';
import { DB, type Db } from '../../db/db.module.js';
import { assignments, teachers, timetableEntries } from '../../db/schema.js';

/** Correction de la fiche d'un enseignant et départ. Ses tâches, notes et heures déjà enregistrées sont conservées. */
@Injectable()
export class TeacherMovesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
    private readonly lifecycle: AccountLifecycleService,
  ) {}

  async update(
    schoolId: string,
    id: string,
    body: z.infer<typeof teacherUpdateSchema>,
  ) {
    await this.db.transaction(async (tx) => {
      const teacher = await this.lock(tx, schoolId, id);
      const phone = teacher.userId
        ? await this.lifecycle.update(teacher.userId, { ...body, schoolId }, tx)
        : await this.accounts.internationalPhone(body.phone, schoolId, tx);
      await tx
        .update(teachers)
        .set({ name: body.name, phone })
        .where(eq(teachers.id, id));
    });
  }

  /** Les classes et les cours de l'enseignant deviennent « à affecter » ; son compte est fermé et son numéro libéré. */
  async leave(
    schoolId: string,
    id: string,
    { leftOn }: z.infer<typeof teacherDepartureSchema>,
  ) {
    await this.db.transaction(async (tx) => {
      const teacher = await this.lock(tx, schoolId, id);
      await tx.delete(assignments).where(eq(assignments.teacherId, id));
      await tx
        .update(timetableEntries)
        .set({ teacherId: null })
        .where(eq(timetableEntries.teacherId, id));
      await tx
        .update(teachers)
        .set({ status: 'Parti', leftOn })
        .where(eq(teachers.id, id));
      if (teacher.userId) await this.lifecycle.close(teacher.userId, tx);
    });
  }

  private async lock(tx: Executor, schoolId: string, id: string) {
    const [teacher] = await tx
      .select()
      .from(teachers)
      .where(and(eq(teachers.id, id), eq(teachers.schoolId, schoolId)))
      .for('update');
    if (!teacher) throw new NotFoundException('Enseignant introuvable.');
    if (teacher.leftOn)
      throw new ConflictException('Cet enseignant a déjà quitté l’école.');
    return teacher;
  }
}
