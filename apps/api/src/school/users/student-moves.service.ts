import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type {
  StudentUpdate,
  studentDepartureSchema,
  studentReturnSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { AccountLifecycleService } from '../../accounts/account-lifecycle.service.js';
import {
  AccountsService,
  type Executor,
} from '../../accounts/accounts.service.js';
import { DB, type Db } from '../../db/db.module.js';
import { classes, students } from '../../db/schema.js';
import { StudentFileService } from './student-file.service.js';
import { code, codeExpiry } from './school-users.shared.js';

/** Vie d'un élève dans l'école : correction de la fiche, changement de classe, départ et retour. Ses notes et absences sont conservées. */
@Injectable()
export class StudentMovesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
    private readonly lifecycle: AccountLifecycleService,
    private readonly file: StudentFileService,
  ) {}

  async update(schoolId: string, id: string, body: StudentUpdate) {
    return this.db.transaction(async (tx) => {
      const student = await this.lock(tx, schoolId, id);
      if (student.leftOn)
        throw new ConflictException(
          'Cet élève a quitté l’école : réinscrivez-le avant de modifier sa fiche.',
        );
      await this.classOf(tx, schoolId, body.classId);
      const { contacts, number, phone, ...details } = body;
      await tx
        .update(students)
        .set({
          ...details,
          // Un matricule vidé garde l'actuel : il figure déjà sur des documents.
          ...(number && {
            number: await this.file.number(tx, schoolId, number, id),
          }),
          ...(await this.account(tx, schoolId, student, body, phone)),
        })
        .where(eq(students.id, id));
      if (contacts) await this.file.setContacts(tx, schoolId, id, contacts);
      return { id, transferred: student.classId !== body.classId };
    });
  }

  /** Compte de l'élève selon son téléphone : corrigé, créé, rouvert, ou fermé quand le numéro est retiré. */
  private async account(
    tx: Executor,
    schoolId: string,
    student: typeof students.$inferSelect,
    body: StudentUpdate,
    phone = student.phone ?? '',
  ): Promise<Partial<typeof students.$inferInsert>> {
    const { userId } = student;
    const name = `${body.firstName} ${body.lastName}`;
    if (!phone) {
      if (userId && student.phone) await this.lifecycle.detach(userId, tx);
      return { phone: null, activated: false, smsSent: false };
    }
    if (!userId) {
      const account = await this.accounts.createStudent(
        { ...body, phone, schoolId },
        tx,
      );
      return { phone: account.phone, userId: account.id };
    }
    if (!student.phone)
      await this.lifecycle.reopen(
        userId,
        await this.accounts.internationalPhone(phone, schoolId, tx),
        tx,
      );
    return {
      phone: await this.lifecycle.update(userId, { name, phone, schoolId }, tx),
    };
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
