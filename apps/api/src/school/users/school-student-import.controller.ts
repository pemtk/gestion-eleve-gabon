import {
  Body,
  ConflictException,
  Controller,
  Inject,
  Post,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { parseStudentCsv, sameKey, studentOfRow } from '@sge/shared';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import {
  AccountsService,
  type InvitedAccount,
} from '../../accounts/accounts.service.js';
import { DB, type Db } from '../../db/db.module.js';
import { classes, students } from '../../db/schema.js';
import { manualCodes } from '../../activation/manual-codes.js';
import { SchoolPolicy } from '../school.policy.js';
import { StudentEnrollmentService } from './student-enrollment.service.js';
import { Allow } from '../access/school-access.js';

interface Pupil {
  firstName: string;
  lastName: string;
  classId: string | null;
  birthDate?: string;
}
/** Même nom dans la même classe, sauf deux dates de naissance différentes (homonymes). */
const isSamePupil = (one: Pupil, other: Pupil) =>
  one.classId === other.classId &&
  sameKey(one.lastName) === sameKey(other.lastName) &&
  sameKey(one.firstName) === sameKey(other.firstName) &&
  (!one.birthDate || !other.birthDate || one.birthDate === other.birthDate);

const csvSchema = z.object({ csv: z.string().min(1) });

/** Import d'élèves par fichier CSV : vérification puis création des comptes (§7.5). */
@Roles('etablissement')
@Allow('users.manage')
@Controller('school')
export class SchoolStudentImportController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly enrollment: StudentEnrollmentService,
    private readonly accounts: AccountsService,
  ) {}

  @Post('students/import/preview')
  async preview(
    @CurrentUser() user: AuthUser,
    @Body({ schema: csvSchema }) body: { csv: string },
  ) {
    const names = (
      await this.db
        .select({ name: classes.name })
        .from(classes)
        .where(eq(classes.schoolId, schoolOf(user)))
    ).map((c) => c.name);
    const { rows, missingColumns } = parseStudentCsv(body.csv, names);
    return {
      missingColumns,
      rows,
      valid: rows.filter((r) => !r.error).length,
      errors: rows.filter((r) => r.error).length,
    };
  }

  @Post('students/import/confirm')
  async confirm(
    @CurrentUser() user: AuthUser,
    @Body({ schema: csvSchema }) body: { csv: string },
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const all = await this.db
      .select()
      .from(classes)
      .where(eq(classes.schoolId, sid));
    const { rows } = parseStudentCsv(
      body.csv,
      all.map((c) => c.name),
    );
    const valid = rows.filter((r) => !r.error);
    const sms = (await this.policy.features(sid)).sms && !manualCodes();
    const skipped = rows
      .filter((r) => r.error)
      .map((r) => ({ line: r.line, reason: r.error! }));
    // Sans téléphone obligatoire, seul le nom évite de créer deux fois un élève quand un fichier est importé de nouveau.
    const enrolled: Pupil[] = await this.db
      .select()
      .from(students)
      .where(and(eq(students.schoolId, sid), isNull(students.leftOn)));
    let imported = 0;
    const accounts: InvitedAccount[] = [];
    for (const r of valid) {
      try {
        const student = studentOfRow(
          r,
          all.find((c) => sameKey(c.name) === sameKey(r.classe))!.id,
        );
        if (enrolled.some((other) => isSamePupil(other, student))) {
          skipped.push({ line: r.line, reason: 'Déjà inscrit dans la classe' });
          continue;
        }
        const { account } = await this.enrollment.insertStudent(sid, student);
        enrolled.push(student);
        if (account) accounts.push(account);
        imported++;
      } catch (e) {
        if (!(e instanceof ConflictException)) throw e;
        skipped.push({
          line: r.line,
          reason: e.message,
        });
      }
    }
    if (sms) this.accounts.inviteStudentsInBackground(accounts);
    return {
      imported,
      skipped: skipped.length,
      skippedRows: skipped,
      smsIncluded: sms,
    };
  }
}
