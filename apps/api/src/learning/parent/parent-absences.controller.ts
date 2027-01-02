import {
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { and, asc, desc, eq, isNull, ne } from 'drizzle-orm';
import { absenceReasonSchema, type ChildAbsence } from '@sge/shared';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { attendanceRecords } from '../../db/schema.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { ParentChildrenService } from './parent-children.service.js';

/** Absences et retards d'un enfant : le parent donne un motif, l'école décide de justifier. */
@Roles('parent')
@Controller('me/parent/children/:id/absences')
export class ParentAbsencesController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly family: ParentChildrenService,
    private readonly policy: SchoolPolicy,
  ) {}

  /** Une ligne par jour, du plus récent au plus ancien, quel que soit le nombre de cours manqués. */
  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ): Promise<ChildAbsence[]> {
    const { s } = await this.family.kid(user.sub, id);
    const rows = await this.db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.schoolId, s.schoolId),
          eq(attendanceRecords.studentId, s.id),
          ne(attendanceRecords.status, 'P'),
        ),
      )
      .orderBy(desc(attendanceRecords.date), asc(attendanceRecords.lesson));
    const days = new Map<string, typeof rows>();
    for (const row of rows)
      days.set(row.date, [...(days.get(row.date) ?? []), row]);
    return [...days].map(([date, lessons]) => {
      const open = lessons.filter((row) => !row.justification);
      const told = open.find((row) => row.parentReason);
      return {
        date,
        status: lessons.some((row) => row.status === 'A') ? 'A' : 'R',
        lessons: lessons.map((row) => row.lesson).filter(Boolean),
        justification: open.length ? null : lessons[0]!.justification,
        reason: told?.parentReason ?? null,
        note: told?.parentNote ?? '',
      };
    });
  }

  /** Le motif vaut pour tous les cours du jour pas encore justifiés ; il peut être corrigé tant que l'école n'a pas décidé. */
  @Post(':date/reason')
  async explain(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('date') date: string,
    @Body({ schema: absenceReasonSchema })
    body: z.infer<typeof absenceReasonSchema>,
  ) {
    const { s } = await this.family.kid(user.sub, id);
    await this.policy.assertWritable(s.schoolId);
    const day = and(
      eq(attendanceRecords.schoolId, s.schoolId),
      eq(attendanceRecords.studentId, s.id),
      eq(attendanceRecords.date, date),
      ne(attendanceRecords.status, 'P'),
    );
    const saved = await this.db
      .update(attendanceRecords)
      .set({ parentReason: body.reason, parentNote: body.note })
      .where(and(day, isNull(attendanceRecords.justification)))
      .returning({ id: attendanceRecords.id });
    if (saved.length) return { sent: true };
    const [known] = await this.db
      .select({ id: attendanceRecords.id })
      .from(attendanceRecords)
      .where(day);
    if (!known) throw new NotFoundException('Absence introuvable.');
    throw new ConflictException('L’école a déjà justifié cette absence.');
  }
}
