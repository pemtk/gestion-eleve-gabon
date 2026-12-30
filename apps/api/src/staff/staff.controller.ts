import {
  Body,
  Controller,
  Get,
  Header,
  Ip,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  staffArchiveSchema,
  staffInputSchema,
  staffUpdateSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { Allow } from '../school/access/school-access.js';
import { staffScope } from './staff-access.service.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { StaffQueryService, type StaffFilter } from './staff-query.service.js';
import { StaffRecordsService } from './staff-records.service.js';

const filterOf = (query: Record<string, unknown>): StaffFilter => {
  const text = (key: string) =>
    typeof query[key] === 'string' ? query[key].slice(0, 100) : undefined;
  return {
    q: text('q'),
    category: text('category'),
    status: text('status'),
    campusId: text('campusId'),
    archived: query.archived === 'true',
  };
};

/** Dossiers du personnel de l'école : liste, fiche, export, modification, départ et retour. */
@Roles('etablissement')
@Allow('staff.read')
@Controller('school')
export class StaffController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly query: StaffQueryService,
    private readonly records: StaffRecordsService,
    private readonly audit: AuditService,
  ) {}

  private trace<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: () => Promise<T>,
  ) {
    return this.audit.traced(
      { action, resourceType: 'staff', resourceId: id, user, ip },
      fn,
    );
  }

  @Get('staff')
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, unknown>) {
    const page = Math.trunc(Number(query.page)) || 1;
    return this.query.list(staffScope(user), filterOf(query), page);
  }

  @Get('staff-summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.query.summary(staffScope(user));
  }

  @Get('staff-export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  export(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.trace(user, ip, 'staff.export', null, () =>
      this.query.exportCsv(staffScope(user), filterOf(query)),
    );
  }

  @Get('staff/:id')
  member(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.query.member(staffScope(user), id);
  }

  @Allow('staff.write')
  @Post('staff')
  async create(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: staffInputSchema }) body: z.infer<typeof staffInputSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const created = await this.records.create(user, staffScope(user), body);
    await this.audit.record({
      action: 'staff.create',
      resourceType: 'staff',
      resourceId: created.id,
      user,
      ip,
    });
    return created;
  }

  @Allow('staff.write')
  @Post('staff-from-teachers')
  async fromTeachers(@CurrentUser() user: AuthUser, @Ip() ip: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.trace(user, ip, 'staff.from-teachers', null, () =>
      this.records.createFromTeachers(user, staffScope(user)),
    );
  }

  @Allow('staff.write')
  @Put('staff/:id')
  async update(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: staffUpdateSchema })
    body: z.infer<typeof staffUpdateSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.trace(user, ip, 'staff.update', id, () =>
      this.records.update(user, staffScope(user), id, body),
    );
    return { ok: true };
  }

  @Allow('staff.archive')
  @Post('staff/:id/archive')
  async archive(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: staffArchiveSchema })
    body: z.infer<typeof staffArchiveSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.trace(user, ip, 'staff.archive', id, () =>
      this.records.archive(user, staffScope(user), id, body),
    );
    return { ok: true };
  }

  @Allow('staff.archive')
  @Post('staff/:id/reactivate')
  async reactivate(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    await this.trace(user, ip, 'staff.reactivate', id, () =>
      this.records.reactivate(user, staffScope(user), id),
    );
    return { ok: true };
  }
}
