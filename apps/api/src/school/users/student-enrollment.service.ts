import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { NewStudent } from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import { isUniqueViolation } from '../../db/errors.js';
import { AccountsService } from '../../accounts/accounts.service.js';
import { students } from '../../db/schema.js';
import { StudentFileService } from './student-file.service.js';
import { code, codeExpiry } from './school-users.shared.js';

/** Inscription d'un élève, et lecture de sa fiche tant qu'il est dans l'école. */
@Injectable()
export class StudentEnrollmentService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
    private readonly file: StudentFileService,
  ) {}

  /**
   * Fiche élève et, s'il a son propre téléphone, son compte (sans mot de passe, à activer par SMS) dans une même transaction,
   * sans envoyer l'invitation. Sans téléphone, `account` est nul : l'école et les parents suivent l'élève, lui ne se connecte pas.
   */
  async insertStudent(schoolId: string, input: NewStudent) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await this.db.transaction(async (tx) => {
          const account = input.phone
            ? await this.accounts.createStudent(
                { ...input, phone: input.phone, schoolId },
                tx,
              )
            : null;
          const student = {
            id: randomUUID(),
            schoolId,
            firstName: input.firstName,
            lastName: input.lastName,
            classId: input.classId,
            number: await this.file.number(tx, schoolId, input.number),
            sex: input.sex ?? '',
            birthDate: input.birthDate ?? '',
            birthPlace: input.birthPlace ?? '',
            address: input.address ?? '',
            phone: account?.phone ?? null,
            userId: account?.id ?? null,
            code: code(),
            codeExpiresAt: codeExpiry(),
            activated: false,
            smsSent: false,
          };
          await tx.insert(students).values(student);
          await this.file.setContacts(
            tx,
            schoolId,
            student.id,
            input.contacts ?? [],
          );
          return { student, account };
        });
      } catch (e) {
        // Code parent déjà pris : nouveau tirage (numéro ou matricule déjà utilisé : 409, renvoyé tel quel).
        if (!isUniqueViolation(e)) throw e;
      }
    }
    throw new ConflictException('Impossible de générer un code parent unique.');
  }

  async student(id: string, sid: string) {
    const [s] = await this.db
      .select()
      .from(students)
      .where(and(eq(students.id, id), eq(students.schoolId, sid)));
    if (!s) throw new NotFoundException('Élève introuvable.');
    if (s.leftOn) throw new ConflictException('Cet élève a quitté l’école.');
    return s;
  }
}
