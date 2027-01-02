import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { studentNumber, type StudentContact } from '@sge/shared';
import {
  AccountsService,
  type Executor,
} from '../../accounts/accounts.service.js';
import { DB, type Db } from '../../db/db.module.js';
import { studentContacts, students } from '../../db/schema.js';

/** Fiche administrative d'un élève : matricule propre à l'école et personnes à joindre. */
@Injectable()
export class StudentFileService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
  ) {}

  /** Matricule saisi s'il est libre, sinon le suivant de l'école ; réservé jusqu'à la fin de la transaction. */
  async number(
    tx: Executor,
    schoolId: string,
    asked: string | undefined,
    studentId = '',
  ): Promise<string> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`students:${schoolId}`}))`,
    );
    if (asked) {
      const [taken] = await tx
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            eq(students.schoolId, schoolId),
            eq(students.number, asked),
            ne(students.id, studentId),
          ),
        );
      if (taken)
        throw new ConflictException(
          `Le matricule ${asked} est déjà celui d’un autre élève.`,
        );
      return asked;
    }
    const [row] = await tx
      .select({
        last: sql<number>`coalesce(max(substring(${students.number} from '^E-([0-9]{1,9})$')::int), 0)`,
      })
      .from(students)
      .where(eq(students.schoolId, schoolId));
    return studentNumber((row?.last ?? 0) + 1);
  }

  /** Remplace les personnes à joindre. */
  async setContacts(
    tx: Executor,
    schoolId: string,
    studentId: string,
    contacts: StudentContact[],
  ) {
    await tx
      .delete(studentContacts)
      .where(eq(studentContacts.studentId, studentId));
    for (const contact of contacts)
      await tx.insert(studentContacts).values({
        ...contact,
        schoolId,
        studentId,
        phone: await this.accounts.internationalPhone(
          contact.phone,
          schoolId,
          tx,
        ),
      });
  }

  /** Personnes à joindre, regroupées par élève. */
  async contactsOf(schoolId: string, studentIds?: string[]) {
    const rows = await this.db
      .select()
      .from(studentContacts)
      .where(
        and(
          eq(studentContacts.schoolId, schoolId),
          studentIds
            ? inArray(studentContacts.studentId, studentIds)
            : undefined,
        ),
      )
      .orderBy(asc(studentContacts.id));
    const byStudent = new Map<
      string,
      { name: string; relation: string; phone: string }[]
    >();
    for (const { studentId, name, relation, phone } of rows)
      byStudent.set(studentId, [
        ...(byStudent.get(studentId) ?? []),
        { name, relation, phone },
      ]);
    return byStudent;
  }
}
