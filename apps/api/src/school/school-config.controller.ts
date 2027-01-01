import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors.js';
import { assignments, classes, teachers } from '../db/schema.js';
import { getSetting, setSetting } from '../db/settings.js';
import { SchoolPolicy } from './school.policy.js';
import { Allow } from './access/school-access.js';

const photoSettingsSchema = z.object({ proofVisibleToParents: z.boolean() });

const assignmentSchema = z.object({
  teacherId: z.string().min(1),
  classId: z.string().min(1),
  subject: z.string().trim().min(1),
  year: z.string().min(1),
  principal: z.boolean().default(false),
});

/** Réglages de l'école : photos de preuve et affectations des enseignants. */
@Roles('etablissement')
@Controller('school')
export class SchoolConfigController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
  ) {}

  /** §11.3 — les photos de preuve sont vues de l'enseignant ; le parent ne les voit que si l'école l'autorise. */
  @Get('photo-settings')
  photoSettings(@CurrentUser() user: AuthUser) {
    return getSetting(this.db, schoolOf(user), 'photos');
  }

  @Put('photo-settings')
  async savePhotoSettings(
    @CurrentUser() user: AuthUser,
    @Body({ schema: photoSettingsSchema })
    body: z.infer<typeof photoSettingsSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await setSetting(this.db, sid, 'photos', body);
    return body;
  }

  /** Affectations de l'école, avec le nom de l'enseignant et de la classe. */
  @Allow('studies')
  @Get('assignments')
  async assignments(@CurrentUser() user: AuthUser) {
    const rows = await this.db
      .select({
        a: assignments,
        teacher: teachers.name,
        className: classes.name,
      })
      .from(assignments)
      .innerJoin(teachers, eq(teachers.id, assignments.teacherId))
      .innerJoin(classes, eq(classes.id, assignments.classId))
      .where(eq(assignments.schoolId, schoolOf(user)))
      .orderBy(assignments.id);
    return rows.map(({ a, teacher, className }) => ({
      id: a.id,
      teacherId: a.teacherId,
      classId: a.classId,
      teacher,
      className,
      subject: a.subject,
      year: a.year,
      principal: a.principal,
    }));
  }

  /** §7.6 — l'enseignant et la classe doivent appartenir à l'école (la base le garantit aussi). */
  @Allow('studies')
  @Post('assignments')
  async assign(
    @CurrentUser() user: AuthUser,
    @Body({ schema: assignmentSchema }) body: z.infer<typeof assignmentSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    try {
      const [a] = await this.db
        .insert(assignments)
        .values({ id: randomUUID(), schoolId: sid, ...body })
        .returning();
      return a;
    } catch (e) {
      if (isForeignKeyViolation(e))
        throw new NotFoundException(
          'Enseignant ou classe introuvable dans votre établissement.',
        );
      if (isUniqueViolation(e))
        throw new ConflictException(
          'Cet enseignant a déjà cette matière dans cette classe.',
        );
      throw e;
    }
  }

  /** Retirer une affectation : l'enseignant n'a plus cette classe ; ses tâches et notes publiées restent. */
  @Allow('studies')
  @Delete('assignments/:id')
  async unassign(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const [row] = await this.db
      .delete(assignments)
      .where(and(eq(assignments.id, id), eq(assignments.schoolId, sid)))
      .returning({ id: assignments.id });
    if (!row) throw new NotFoundException('Affectation introuvable.');
    return row;
  }
}
