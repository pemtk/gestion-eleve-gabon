import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
} from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { gradeInputSchema, todayIso } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import {
  evaluations,
  grades,
  studentParents,
  students,
} from '../../db/schema.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { assertTeaches } from '../context.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { currentPeriod } from '../../school/school-years.js';
import { TeacherRosterService } from './teacher-roster.service.js';

/** Saisie et publication des notes d'une évaluation. */
@Roles('enseignant')
@Controller('me/teacher')
export class TeacherGradesController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly roster: TeacherRosterService,
    private readonly notifications: NotificationsService,
    private readonly policy: SchoolPolicy,
  ) {}

  /** Année et trimestre en cours : proposés par défaut à la saisie des notes. */
  @Get('period')
  period(@CurrentUser() user: AuthUser) {
    return currentPeriod(this.db, schoolOf(user));
  }

  /**
   * Publication des notes d'une évaluation (classe × matière × trimestre × libellé) : l'élève et le parent les voient aussitôt.
   * Rejouable : l'évaluation est unique, une note déjà publiée n'est jamais écrasée (la correction passe par l'école, avec motif).
   */
  @Post('grades')
  async publishGrades(
    @CurrentUser() user: AuthUser,
    @Body({ schema: gradeInputSchema }) body: z.infer<typeof gradeInputSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const mine = await assertTeaches(this.db, user, body.classId, body.subject);
    const { year, open } = await currentPeriod(this.db, sid);
    if (!open.includes(body.trimester))
      throw new BadRequestException(
        'Ce trimestre n’a pas encore commencé : choisissez un trimestre en cours ou passé.',
      );
    const ids = new Set(
      (await this.roster.roster(sid, body.classId)).map((s) => s.id),
    );
    if (!body.entries.length)
      throw new BadRequestException('Saisissez au moins une note.');
    if (body.entries.some((e) => !ids.has(e.studentId)))
      throw new BadRequestException(
        'Une note concerne un élève qui n’est pas dans cette classe.',
      );
    let inserted: { id: number; studentId: string }[] = [];
    const summary = await this.db.transaction(async (tx) => {
      await tx
        .insert(evaluations)
        .values({
          id: randomUUID(),
          schoolId: sid,
          classId: body.classId,
          subject: body.subject,
          year,
          trimester: body.trimester,
          label: body.label,
          coefficient: body.coefficient,
          heldOn: body.heldOn ?? todayIso(),
          teacherId: mine.teacherId,
        })
        .onConflictDoNothing();
      const [ev] = await tx
        .select()
        .from(evaluations)
        .where(
          and(
            eq(evaluations.classId, body.classId),
            eq(evaluations.subject, body.subject),
            eq(evaluations.year, year),
            eq(evaluations.trimester, body.trimester),
            eq(evaluations.label, body.label),
          ),
        );
      inserted = await tx
        .insert(grades)
        .values(
          body.entries.map((e) => ({
            evaluationId: ev!.id,
            studentId: e.studentId,
            value: e.value,
            comment: e.comment,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: grades.id, studentId: grades.studentId });
      return {
        evaluationId: ev!.id,
        published: inserted.length,
        alreadyPublished: body.entries.length - inserted.length,
        notified: inserted.length,
      };
    });
    // §5.4 — une note publiée prévient l'élève et ses parents (une fois par note).
    if (inserted.length) {
      const ids = inserted.map((g) => g.studentId);
      const rows = await this.db
        .select()
        .from(students)
        .where(inArray(students.id, ids));
      const links = await this.db
        .select()
        .from(studentParents)
        .where(inArray(studentParents.studentId, ids));
      for (const g of inserted) {
        const s = rows.find((r) => r.id === g.studentId);
        if (!s) continue;
        await this.notifications.notify([s.userId], {
          kind: 'grade_student',
          params: { subject: body.subject, label: body.label },
          target: '/resultats',
          dedupe: `a4:${g.id}:eleve`,
        });
        await this.notifications.notify(
          links.filter((l) => l.studentId === s.id).map((l) => l.parentUserId),
          {
            kind: 'grade_parent',
            params: {
              firstName: s.firstName,
              subject: body.subject,
              label: body.label,
            },
            target: '/activite',
            pref: 'a4',
            dedupe: `a4:${g.id}`,
          },
        );
      }
    }
    return summary;
  }
}
