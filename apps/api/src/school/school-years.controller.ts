import {
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { schoolYearSchema } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Executor } from '../accounts/accounts.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isUniqueViolation } from '../db/errors.js';
import {
  assignments,
  evaluations,
  fees,
  reportCards,
  schoolYears,
  subjectRemarks,
} from '../db/schema.js';
import { syncStudentFees } from '../fees/sync-student-fees.js';
import { Allow } from './access/school-access.js';
import { SchoolPolicy } from './school.policy.js';

type YearInput = z.infer<typeof schoolYearSchema>;

/** Années scolaires (§7.2) : chacune garde ses trimestres et ses notes ; une seule est active. */
@Roles('etablissement')
@Controller('school')
export class SchoolYearsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
  ) {}

  /** De la plus récente à la plus ancienne. */
  @Allow('studies')
  @Get('years')
  years(@CurrentUser() user: AuthUser) {
    return this.db
      .select()
      .from(schoolYears)
      .where(eq(schoolYears.schoolId, schoolOf(user)))
      .orderBy(desc(schoolYears.start));
  }

  /** Crée une année en brouillon, ou modifie celle dont l'identifiant est donné (une année active le reste). */
  @Put('years')
  async save(
    @CurrentUser() user: AuthUser,
    @Body({ schema: schoolYearSchema }) { id, ...body }: YearInput,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    try {
      return await this.db.transaction(async (tx) => {
        if (id) return this.change(tx, sid, id, body);
        const [created] = await tx
          .insert(schoolYears)
          .values({ id: randomUUID(), schoolId: sid, ...body })
          .returning();
        return created!;
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('Une année porte déjà ce libellé.');
      throw e;
    }
  }

  /** L'année choisie devient l'année en cours ; la précédente et ses notes restent consultables. Les affectations sont reconduites. */
  @Post('years/:id/activate')
  async activate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.db.transaction(async (tx) => {
      // Ce qui reste dû pour l'année qui se termine est arrêté avant d'en changer.
      await syncStudentFees(tx, sid);
      await tx
        .update(schoolYears)
        .set({ active: false })
        .where(and(eq(schoolYears.schoolId, sid), ne(schoolYears.id, id)));
      const [year] = await tx
        .update(schoolYears)
        .set({ active: true })
        .where(and(eq(schoolYears.id, id), eq(schoolYears.schoolId, sid)))
        .returning();
      if (!year) throw new NotFoundException('Année scolaire introuvable.');
      await tx
        .update(assignments)
        .set({ year: year.label })
        .where(eq(assignments.schoolId, sid));
      // Notes publiées avant toute année active.
      await this.relabel(tx, sid, [''], year.label);
      return year;
    });
  }

  private async change(
    tx: Executor,
    sid: string,
    id: string,
    body: Omit<YearInput, 'id'>,
  ) {
    const [before] = await tx
      .select()
      .from(schoolYears)
      .where(and(eq(schoolYears.id, id), eq(schoolYears.schoolId, sid)))
      .for('update');
    if (!before) throw new NotFoundException('Année scolaire introuvable.');
    const [updated] = await tx
      .update(schoolYears)
      .set(body)
      .where(eq(schoolYears.id, id))
      .returning();
    if (before.label !== body.label) {
      await this.relabel(tx, sid, [before.label], body.label);
      await tx
        .update(assignments)
        .set({ year: body.label })
        .where(
          and(
            eq(assignments.schoolId, sid),
            eq(assignments.year, before.label),
          ),
        );
    }
    return updated!;
  }

  private async relabel(tx: Executor, sid: string, from: string[], to: string) {
    await tx
      .update(evaluations)
      .set({ year: to })
      .where(
        and(eq(evaluations.schoolId, sid), inArray(evaluations.year, from)),
      );
    // Bulletins, appréciations et tarifs suivent le libellé de leur année.
    for (const table of [reportCards, subjectRemarks, fees])
      await tx
        .update(table)
        .set({ year: to })
        .where(and(eq(table.schoolId, sid), inArray(table.year, from)));
  }
}
