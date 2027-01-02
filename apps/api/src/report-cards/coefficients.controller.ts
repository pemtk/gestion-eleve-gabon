import {
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Put,
} from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  coefficientsSchema,
  type CoefficientsInput,
  type SubjectCoefficients,
} from '@sge/shared';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  assignments,
  classes,
  classSubjects,
  evaluations,
  schoolSubjects,
} from '../db/schema.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';

/** Coefficients des matières : une valeur pour l'école, et une valeur propre aux classes qui en ont besoin. */
@Roles('etablissement')
@Allow('studies')
@Controller('school/coefficients')
export class CoefficientsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
  ) {}

  /** Toutes les matières enseignées, notées ou déjà réglées dans l'école. */
  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<SubjectCoefficients[]> {
    const sid = schoolOf(user);
    const [school, own, taught, graded] = await Promise.all([
      this.db
        .select()
        .from(schoolSubjects)
        .where(eq(schoolSubjects.schoolId, sid)),
      this.db
        .select()
        .from(classSubjects)
        .where(eq(classSubjects.schoolId, sid)),
      this.db
        .selectDistinct({
          subject: assignments.subject,
          classId: assignments.classId,
        })
        .from(assignments)
        .where(eq(assignments.schoolId, sid)),
      this.db
        .selectDistinct({
          subject: evaluations.subject,
          classId: evaluations.classId,
        })
        .from(evaluations)
        .where(eq(evaluations.schoolId, sid)),
    ]);
    const used = [...taught, ...graded, ...own];
    const names = new Set([
      ...school.map((row) => row.name),
      ...used.map((row) => row.subject),
    ]);
    return [...names]
      .sort((a, b) => a.localeCompare(b, 'fr'))
      .map((subject) => ({
        subject,
        school: school.find((row) => row.name === subject)?.coefficient ?? null,
        classes: Object.fromEntries(
          own
            .filter((row) => row.subject === subject)
            .map((row) => [row.classId, row.coefficient]),
        ),
        taughtIn: [
          ...new Set(
            used
              .filter((row) => row.subject === subject)
              .map((row) => row.classId),
          ),
        ],
      }));
  }

  /** Enregistre les valeurs de l'école ou d'une classe ; une valeur vide revient à la valeur par défaut. */
  @Put()
  async save(
    @CurrentUser() user: AuthUser,
    @Body({ schema: coefficientsSchema }) body: CoefficientsInput,
  ) {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    const { classId } = body;
    const rows = [
      ...new Map(body.coefficients.map((row) => [row.subject, row])).values(),
    ];
    const cleared = rows
      .filter((row) => row.coefficient === null)
      .map((row) => row.subject);
    const kept = rows.flatMap(({ subject, coefficient }) =>
      coefficient === null ? [] : [{ schoolId, subject, coefficient }],
    );
    await this.db.transaction(async (tx) => {
      if (classId) {
        const [own] = await tx
          .select({ id: classes.id })
          .from(classes)
          .where(and(eq(classes.id, classId), eq(classes.schoolId, schoolId)));
        if (!own) throw new NotFoundException('Classe introuvable.');
        if (cleared.length)
          await tx
            .delete(classSubjects)
            .where(
              and(
                eq(classSubjects.classId, classId),
                inArray(classSubjects.subject, cleared),
              ),
            );
        if (kept.length)
          await tx
            .insert(classSubjects)
            .values(kept.map((row) => ({ ...row, classId })))
            .onConflictDoUpdate({
              target: [classSubjects.classId, classSubjects.subject],
              set: { coefficient: sql`excluded.coefficient` },
            });
        return;
      }
      if (cleared.length)
        await tx
          .delete(schoolSubjects)
          .where(
            and(
              eq(schoolSubjects.schoolId, schoolId),
              inArray(schoolSubjects.name, cleared),
            ),
          );
      if (kept.length)
        await tx
          .insert(schoolSubjects)
          .values(
            kept.map(({ subject, coefficient }) => ({
              schoolId,
              name: subject,
              coefficient,
            })),
          )
          .onConflictDoUpdate({
            target: [schoolSubjects.schoolId, schoolSubjects.name],
            set: { coefficient: sql`excluded.coefficient` },
          });
    });
    return this.list(user);
  }
}
