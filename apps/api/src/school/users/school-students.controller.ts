import {
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import {
  formatCode,
  initials,
  longDate,
  newStudentSchema,
  studentDepartureSchema,
  studentReturnSchema,
  studentUpdateSchema,
} from '@sge/shared';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { AccountsService } from '../../accounts/accounts.service.js';
import { classes, studentParents, students, users } from '../../db/schema.js';
import { manualCodes } from '../../activation/manual-codes.js';
import { SchoolPolicy } from '../school.policy.js';
import { code, codeExpiry } from './school-users.shared.js';
import { StudentEnrollmentService } from './student-enrollment.service.js';
import { StudentFileService } from './student-file.service.js';
import { StudentMovesService } from './student-moves.service.js';
import { Allow } from '../access/school-access.js';

/** Élèves de l'école : liste, création manuelle, code parent et renvoi du SMS d'activation (§7.5). */
@Roles('etablissement')
@Allow('users.manage')
@Controller('school')
export class SchoolStudentsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly accounts: AccountsService,
    private readonly enrollment: StudentEnrollmentService,
    private readonly moves: StudentMovesService,
    private readonly file: StudentFileService,
  ) {}

  /** Élèves inscrits ; `?left=1` : élèves partis, avec leur dernière classe. */
  @Get('students')
  async students(@CurrentUser() user: AuthUser, @Query('left') left?: string) {
    const sid = schoolOf(user);
    const rows = await this.db
      .select({ s: students, className: classes.name })
      .from(students)
      .leftJoin(classes, eq(classes.id, students.classId))
      .where(
        and(
          eq(students.schoolId, sid),
          left ? isNotNull(students.leftOn) : isNull(students.leftOn),
        ),
      )
      .orderBy(students.lastName, students.firstName);
    const parents = await this.db
      .select({ p: studentParents })
      .from(studentParents)
      .innerJoin(students, eq(students.id, studentParents.studentId))
      .where(eq(students.schoolId, sid))
      .orderBy(studentParents.id);
    const contacts = await this.file.contactsOf(sid);
    return rows.map(({ s, className }) => ({
      ...s,
      contacts: contacts.get(s.id) ?? [],
      className: className ?? s.lastClass ?? '',
      codeLabel: formatCode(s.code),
      codeValidUntil: longDate(s.codeExpiresAt),
      initials: initials(`${s.firstName} ${s.lastName}`),
      parents: parents
        .filter(({ p }) => p.studentId === s.id)
        .map(({ p }) => ({ name: p.name, relation: p.relation })),
    }));
  }

  /** §7.5 — création manuelle : un élève qui a son téléphone reçoit un SMS d'activation (formule Standard et plus). */
  @Post('students')
  async createStudent(
    @CurrentUser() user: AuthUser,
    @Body({ schema: newStudentSchema }) body: z.infer<typeof newStudentSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const [cls] = await this.db
      .select({ id: classes.id })
      .from(classes)
      .where(and(eq(classes.id, body.classId), eq(classes.schoolId, sid)));
    if (!cls) throw new NotFoundException('Classe introuvable.');
    const sms = (await this.policy.features(sid)).sms && !manualCodes();
    const { student, account } = await this.enrollment.insertStudent(sid, body);
    const smsSent =
      sms && !!account && (await this.accounts.inviteStudent(account));
    return { student: { ...student, smsSent }, smsSent, smsIncluded: sms };
  }

  /** Corriger la fiche ou changer l'élève de classe. */
  @Patch('students/:id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: studentUpdateSchema })
    body: z.infer<typeof studentUpdateSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.moves.update(sid, id, body);
  }

  @Post('students/:id/leave')
  async leave(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: studentDepartureSchema })
    body: z.infer<typeof studentDepartureSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.moves.leave(sid, id, body);
    return { left: true };
  }

  @Post('students/:id/return')
  async return(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: studentReturnSchema })
    body: z.infer<typeof studentReturnSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.moves.return(sid, id, body);
    return { left: false };
  }

  @Post('students/:id/regenerate-code')
  async regenerate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.enrollment.student(id, sid);
    const next = code();
    await this.db
      .update(students)
      .set({ code: next, codeExpiresAt: codeExpiry() })
      .where(and(eq(students.id, id), eq(students.schoolId, sid)));
    return { code: next, codeLabel: formatCode(next) };
  }

  @Post('students/:id/send-code')
  async sendCode(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const sid = schoolOf(user);
    await this.policy.require(sid, 'sms');
    const st = await this.enrollment.student(id, sid);
    const [account] = st.userId
      ? await this.db.select().from(users).where(eq(users.id, st.userId))
      : [];
    const pending = !!account && !account.activated;
    if (!st.phone)
      throw new ConflictException(
        'Cet élève n’a pas de téléphone : ajoutez-le à sa fiche pour lui ouvrir un compte.',
      );
    const sent = pending && (await this.accounts.inviteStudent(account));
    return { sent, activated: !pending };
  }
}
