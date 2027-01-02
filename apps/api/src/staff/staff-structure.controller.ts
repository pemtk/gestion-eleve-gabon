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
import { and, asc, count, eq, isNull } from 'drizzle-orm';
import {
  campusInputSchema,
  departmentInputSchema,
  staffSettingsSchema,
  type StaffStructure,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors.js';
import { getSetting, setSetting } from '../db/settings.js';
import { campuses, departments, staff, teachers } from '../db/schema.js';
import { Allow } from '../school/access/school-access.js';
import { inScope, staffScope } from './staff-access.service.js';
import { SchoolPolicy } from '../school/school.policy.js';

/** Organisation des ressources humaines : campus, départements et délai d'alerte des contrats. */
@Roles('etablissement')
@Allow('staff.settings')
@Controller('school')
export class StaffStructureController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
  ) {}

  /** Choix proposés dans les formulaires et les filtres ; un accès de campus ne voit que le sien. */
  @Allow('staff.read')
  @Get('staff-structure')
  async structure(@CurrentUser() user: AuthUser): Promise<StaffStructure> {
    const sid = schoolOf(user);
    const scope = staffScope(user);
    const [sites, services, people, free, setting] = await Promise.all([
      this.db
        .select({ campus: campuses, staffCount: count(staff.id) })
        .from(campuses)
        .leftJoin(
          staff,
          and(eq(staff.campusId, campuses.id), isNull(staff.archivedAt)),
        )
        .where(
          and(
            eq(campuses.schoolId, sid),
            scope.campusId ? eq(campuses.id, scope.campusId) : undefined,
          ),
        )
        .groupBy(campuses.id)
        .orderBy(asc(campuses.name)),
      this.db
        .select({
          id: departments.id,
          name: departments.name,
          staffCount: count(staff.id),
        })
        .from(departments)
        .leftJoin(
          staff,
          and(
            eq(staff.departmentId, departments.id),
            inScope(scope),
            isNull(staff.archivedAt),
          ),
        )
        .where(eq(departments.schoolId, sid))
        .groupBy(departments.id)
        .orderBy(asc(departments.name)),
      this.db
        .select({
          id: staff.id,
          firstName: staff.firstName,
          lastName: staff.lastName,
        })
        .from(staff)
        .where(and(inScope(scope), isNull(staff.archivedAt)))
        .orderBy(asc(staff.lastName), asc(staff.firstName)),
      this.db
        .select({ id: teachers.id, name: teachers.name })
        .from(teachers)
        .leftJoin(staff, eq(staff.teacherId, teachers.id))
        .where(and(eq(teachers.schoolId, sid), isNull(staff.id)))
        .orderBy(asc(teachers.name)),
      getSetting(this.db, sid, 'staff'),
    ]);
    const managers = people.map((person) => ({
      id: person.id,
      name: `${person.lastName} ${person.firstName}`.trim(),
    }));
    return {
      campuses: sites.map(
        ({ campus: { schoolId: _s, ...campus }, staffCount }) => ({
          ...campus,
          managerName:
            managers.find(({ id }) => id === campus.managerId)?.name ?? null,
          staffCount,
        }),
      ),
      departments: services,
      contractAlertDays: setting.contractAlertDays,
      managers,
      freeTeachers: scope.campusId ? [] : free,
    };
  }

  @Post('campuses')
  async addCampus(
    @CurrentUser() user: AuthUser,
    @Body({ schema: campusInputSchema })
    body: z.infer<typeof campusInputSchema>,
  ) {
    const schoolId = await this.writable(user);
    await this.assertManager(schoolId, body.managerId);
    const id = randomUUID();
    await this.guarded(() =>
      this.db.insert(campuses).values({ ...body, id, schoolId }),
    );
    return { id };
  }

  @Put('campuses/:id')
  async updateCampus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: campusInputSchema })
    body: z.infer<typeof campusInputSchema>,
  ) {
    const schoolId = await this.writable(user);
    await this.assertManager(schoolId, body.managerId);
    const rows = await this.guarded(() =>
      this.db
        .update(campuses)
        .set(body)
        .where(and(eq(campuses.id, id), eq(campuses.schoolId, schoolId)))
        .returning({ id: campuses.id }),
    );
    return this.found(rows);
  }

  @Delete('campuses/:id')
  async removeCampus(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.removeUnused(user, campuses, id);
  }

  @Post('departments')
  async addDepartment(
    @CurrentUser() user: AuthUser,
    @Body({ schema: departmentInputSchema })
    body: z.infer<typeof departmentInputSchema>,
  ) {
    const schoolId = await this.writable(user);
    const id = randomUUID();
    await this.guarded(() =>
      this.db.insert(departments).values({ ...body, id, schoolId }),
    );
    return { id };
  }

  @Delete('departments/:id')
  async removeDepartment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.removeUnused(user, departments, id);
  }

  @Put('staff-settings')
  async settings(
    @CurrentUser() user: AuthUser,
    @Body({ schema: staffSettingsSchema })
    body: z.infer<typeof staffSettingsSchema>,
  ) {
    const schoolId = await this.writable(user);
    await setSetting(this.db, schoolId, 'staff', body);
    return body;
  }

  private async writable(user: AuthUser): Promise<string> {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    return schoolId;
  }

  /** Le responsable d'un campus travaille dans l'école, sur ce campus ou un autre. */
  private async assertManager(schoolId: string, managerId: string | null) {
    if (!managerId) return;
    const [person] = await this.db
      .select({ id: staff.id })
      .from(staff)
      .where(
        and(
          eq(staff.id, managerId),
          eq(staff.schoolId, schoolId),
          isNull(staff.archivedAt),
        ),
      );
    if (!person) throw new NotFoundException('Responsable introuvable.');
  }

  private async removeUnused(
    user: AuthUser,
    table: typeof campuses | typeof departments,
    id: string,
  ) {
    const schoolId = await this.writable(user);
    const rows = await this.guarded(() =>
      this.db
        .delete(table)
        .where(and(eq(table.id, id), eq(table.schoolId, schoolId)))
        .returning({ id: table.id }),
    );
    return this.found(rows);
  }

  private found(rows: unknown[]) {
    if (!rows.length) throw new NotFoundException('Élément introuvable.');
    return { ok: true };
  }

  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('Ce nom existe déjà.');
      if (isForeignKeyViolation(e))
        throw new ConflictException(
          'Des dossiers du personnel (archivés compris) y sont rattachés : changez-les d’abord.',
        );
      throw e;
    }
  }
}
