import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type {
  studentDepartureSchema,
  studentReturnSchema,
  studentUpdateSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { AccountLifecycleService } from '../../accounts/account-lifecycle.service.js';
import {
  AccountsService,
  type Executor,
} from '../../accounts/accounts.service.js';
import { DB, type Db } from '../../db/db.module.js';
import { classes, students } from '../../db/schema.js';
import { code, codeExpiry } from './school-users.shared.js';

/** Vie d'un élève dans l'école : correction de la fiche, changement de classe, départ et retour. Ses notes et absences sont conservées. */
@Injectable()
export class StudentMovesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
    private readonly lifecycle: AccountLifecycleService,
  ) {}

  async update(
    schoolId: string,
    id: string,
    body: z.infer<typeof studentUpdateSchema>,
  ) {
    return this.db.transaction(async (tx) => {
      const student = await this.lock(tx, schoolId, id);
      if (student.leftOn)
        throw new ConflictException(
          'Cet élève a quitté l’école : réinscrivez-le avant de modifier sa fiche.',
        );
      await this.classOf(tx, schoolId, body.classId);
      const phone = student.userId
        ? await this.lifecycle.update(
            student.userId,
            {
              name: `${body.firstName} ${body.lastName}`,
              phone: body.phone,
              schoolId,
            },
            tx,
          )
        : await this.accounts.internationalPhone(body.phone, schoolId, tx);
      await tx
        .update(students)
        .set({ ...body, phone })
        .where(eq(students.id, id));
      return { id, transferred: student.classId !== body.classId };
    });
  }

  /** L'élève sort des listes, des appels et des effectifs ; son compte est fermé et son numéro libéré. */
  async leave(
    schoolId: string,
    id: string,
    body: z.infer<typeof studentDepartureSchema>,
  ) {
    await this.db.transaction(async (tx) => {
      const student = await this.lock(tx, schoolId, id);
      if (student.leftOn || !student.classId)
        throw new ConflictException('Cet élève a déjà quitté l’école.');
      const { name } = await this.classOf(tx, schoolId, student.classId);
      await tx
        .update(students)
        .set({
          classId: null,
          lastClass: name,
          leftOn: body.leftOn,
          leftReason: body.reason,
          // L'ancien code ne doit plus rattacher personne.
          codeExpiresAt: new Date(),
        })
        .where(eq(students.id, id));
      if (student.userId) await this.lifecycle.close(student.userId, tx);
    });
  }

  async return(
    schoolId: string,
    id: string,
    body: z.infer<typeof studentReturnSchema>,
  ) {
    await this.db.transaction(async (tx) => {
      const student = await this.lock(tx, schoolId, id);
      if (!student.leftOn)
        throw new ConflictException('Cet élève est déjà inscrit.');
      await this.classOf(tx, schoolId, body.classId);
      await tx
        .update(students)
        .set({
          classId: body.classId,
          lastClass: null,
          leftOn: null,
          leftReason: null,
          code: code(),
          codeExpiresAt: codeExpiry(),
        })
        .where(eq(students.id, id));
      if (student.userId && student.phone)
        await this.lifecycle.reopen(student.userId, student.phone, tx);
    });
  }

  private async lock(tx: Executor, schoolId: string, id: string) {
    const [student] = await tx
      .select()
      .from(students)
      .where(and(eq(students.id, id), eq(students.schoolId, schoolId)))
      .for('update');
    if (!student) throw new NotFoundException('Élève introuvable.');
    return student;
  }

  private async classOf(tx: Executor, schoolId: string, classId: string) {
    const [row] = await tx
      .select({ name: classes.name })
      .from(classes)
      .where(and(eq(classes.id, classId), eq(classes.schoolId, schoolId)));
    if (!row) throw new NotFoundException('Classe introuvable.');
    return row;
  }
}
