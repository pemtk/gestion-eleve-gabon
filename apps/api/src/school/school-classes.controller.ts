import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { and, count, eq } from 'drizzle-orm';
import { compareClassNames, classInputSchema, pct } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors.js';
import { classes, students } from '../db/schema.js';
import { IndicatorsService } from '../indicators/indicators.service.js';
import { Allow } from './access/school-access.js';
import { SchoolPolicy } from './school.policy.js';

const nameTaken = (e: unknown) =>
  isUniqueViolation(e)
    ? new ConflictException(
        'Une classe porte déjà ce nom dans votre établissement.',
      )
    : e;

/** Classes de l'école : liste avec l'effectif réel, création, modification et suppression. */
@Roles('etablissement')
@Controller('school')
export class SchoolClassesController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly indicators: IndicatorsService,
  ) {}

  @Allow('studies', 'users.manage', 'communication')
  @Get('classes')
  async classes(@CurrentUser() user: AuthUser) {
    const sid = schoolOf(user);
    const [rows, enrolled, [stats]] = await Promise.all([
      this.db
        .select()
        .from(classes)
        .where(eq(classes.schoolId, sid))
        .orderBy(classes.id),
      this.db
        .select({ classId: students.classId, n: count() })
        .from(students)
        .where(eq(students.schoolId, sid))
        .groupBy(students.classId),
      // La complétion est mesurée (tâches terminées sur 7 jours) ; null = rien à mesurer.
      this.indicators.schools([sid], 7),
    ]);
    const headcount = new Map(enrolled.map((row) => [row.classId, row.n]));
    const measured = new Map(
      (stats?.classes ?? []).map((c) => [c.id, pct(c.done, c.expected)]),
    );
    rows.sort((a, b) => compareClassNames(a.name, b.name));
    return rows.map(({ id, name, level, capacity }) => ({
      id,
      name,
      level,
      capacity,
      students: headcount.get(id) ?? 0,
      completion: measured.get(id) ?? null,
    }));
  }

  @Allow('studies')
  @Post('classes')
  async createClass(
    @CurrentUser() user: AuthUser,
    @Body({ schema: classInputSchema }) body: z.infer<typeof classInputSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    try {
      const [created] = await this.db
        .insert(classes)
        .values({ id: randomUUID(), schoolId: sid, ...body })
        .returning();
      return { ...created, students: 0 };
    } catch (e) {
      throw nameTaken(e);
    }
  }

  @Allow('studies')
  @Patch('classes/:id')
  async updateClass(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: classInputSchema }) body: z.infer<typeof classInputSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    try {
      const [updated] = await this.db
        .update(classes)
        .set(body)
        .where(and(eq(classes.id, id), eq(classes.schoolId, sid)))
        .returning({ id: classes.id });
      if (!updated) throw new NotFoundException('Classe introuvable.');
      return updated;
    } catch (e) {
      throw nameTaken(e);
    }
  }

  /** Seule une classe jamais utilisée se supprime : la base refuse dès qu'un élève, une note, une tâche ou un cours y est rattaché. */
  @Allow('studies')
  @Delete('classes/:id')
  async deleteClass(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    try {
      const [deleted] = await this.db
        .delete(classes)
        .where(and(eq(classes.id, id), eq(classes.schoolId, sid)))
        .returning({ id: classes.id });
      if (!deleted) throw new NotFoundException('Classe introuvable.');
      return deleted;
    } catch (e) {
      if (isForeignKeyViolation(e))
        throw new ConflictException(
          'Cette classe est utilisée (élèves, affectations, cours, tâches, notes ou appels) : elle ne peut pas être supprimée. Vous pouvez la renommer.',
        );
      throw e;
    }
  }
}
