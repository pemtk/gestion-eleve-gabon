import {
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  inviteSchema,
  teacherDepartureSchema,
  teacherUpdateSchema,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { manualCodes } from '../../activation/manual-codes.js';
import { DB, type Db } from '../../db/db.module.js';
import {
  AccountsService,
  type InvitedAccount,
} from '../../accounts/accounts.service.js';
import { assignments, classes, teachers, users } from '../../db/schema.js';
import { SchoolPolicy } from '../school.policy.js';
import { TeacherMovesService } from './teacher-moves.service.js';
import { Allow } from '../access/school-access.js';

const invitationStatus = (smsSent: boolean) =>
  // Sans SMS, la direction remet un code en main propre : rien n'a échoué.
  smsSent || manualCodes() ? 'Invitation envoyée' : 'Invitation non envoyée';

/** Enseignants de l'école : liste, invitation par SMS et renvoi de l'invitation. */
@Roles('etablissement')
@Allow('users.manage')
@Controller('school')
export class SchoolTeachersController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly accounts: AccountsService,
    private readonly moves: TeacherMovesService,
  ) {}

  /** Enseignants de l'école ; la colonne « Affectations » est calculée (« Maths · 3ème B, 4ème A »). */
  @Allow('users.manage', 'studies')
  @Get('teachers')
  async teachers(@CurrentUser() user: AuthUser) {
    const sid = schoolOf(user);
    const [rows, aff] = await Promise.all([
      this.db
        .select()
        .from(teachers)
        .where(and(eq(teachers.schoolId, sid), isNull(teachers.leftOn)))
        .orderBy(teachers.id),
      this.db
        .select({ a: assignments, className: classes.name })
        .from(assignments)
        .innerJoin(classes, eq(classes.id, assignments.classId))
        .where(eq(assignments.schoolId, sid))
        .orderBy(classes.name),
    ]);
    return rows.map(({ userId: _u, ...t }) => {
      const bySubject = new Map<string, string[]>();
      for (const { a, className } of aff.filter(
        ({ a }) => a.teacherId === t.id,
      ))
        bySubject.set(a.subject, [
          ...(bySubject.get(a.subject) ?? []),
          className,
        ]);
      return {
        ...t,
        assignments: [...bySubject.entries()]
          .map(([subject, cls]) => `${subject} · ${cls.join(', ')}`)
          .join(' ; '),
      };
    });
  }

  @Post('teachers/invite')
  async invite(
    @CurrentUser() user: AuthUser,
    @Body({ schema: inviteSchema }) body: z.infer<typeof inviteSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    // Une école a besoin de ses enseignants dans toutes les formules ; seul l'envoi du SMS dépend de la formule.
    const sms = (await this.policy.features(sid)).sms && !manualCodes();
    const { teacher, account } = await this.db.transaction(async (tx) => {
      const account = await this.accounts.create(
        {
          role: 'enseignant',
          name: body.name,
          phone: body.phone,
          schoolId: sid,
          title: 'Enseignant',
        },
        tx,
      );
      const [teacher] = await tx
        .insert(teachers)
        .values({
          id: randomUUID(),
          schoolId: sid,
          userId: account.id,
          name: body.name,
          phone: account.phone,
          status: sms || manualCodes() ? 'Invitation envoyée' : 'À activer',
        })
        .returning();
      return { teacher: teacher!, account };
    });
    const smsSent = sms && (await this.inviteTeacher(teacher.id, account));
    const { userId: _u, ...rest } = teacher;
    return {
      ...rest,
      status: sms ? invitationStatus(smsSent) : teacher.status,
      assignments: '',
      smsSent,
      smsIncluded: sms,
    };
  }

  @Patch('teachers/:id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: teacherUpdateSchema })
    body: z.infer<typeof teacherUpdateSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.moves.update(sid, id, body);
    return { id };
  }

  @Post('teachers/:id/leave')
  async leave(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: teacherDepartureSchema })
    body: z.infer<typeof teacherDepartureSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.moves.leave(sid, id, body);
    return { left: true };
  }

  @Post('teachers/:id/resend')
  async resend(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const [t] = await this.db
      .select()
      .from(teachers)
      .where(and(eq(teachers.id, id), eq(teachers.schoolId, sid)));
    if (!t) throw new NotFoundException();
    const [account] = t.userId
      ? await this.db.select().from(users).where(eq(users.id, t.userId))
      : [];
    const pending = !!account && !account.activated;
    const smsSent = pending && (await this.inviteTeacher(t.id, account));
    const { userId: _u, ...rest } = t;
    return {
      ...rest,
      status: pending ? invitationStatus(smsSent) : t.status,
      assignments: '',
      smsSent,
      activated: !pending,
    };
  }

  /** Envoie l'invitation et note sur la fiche si le SMS est parti. */
  private async inviteTeacher(teacherId: string, account: InvitedAccount) {
    const smsSent = await this.accounts.invite(account);
    await this.db
      .update(teachers)
      .set({ status: invitationStatus(smsSent) })
      .where(eq(teachers.id, teacherId));
    return smsSent;
  }
}
