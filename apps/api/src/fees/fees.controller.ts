import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  Ip,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  compareClassNames,
  feeSchema,
  type Fee,
  type FeeInput,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../accounts/accounts.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { classes, feeClasses, fees } from '../db/schema.js';
import { Allow } from '../school/access/school-access.js';
import { currentPeriod } from '../school/school-years.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { syncStudentFees } from './sync-student-fees.js';

/** Tarifs de l'année en cours. Modifier un tarif change aussitôt ce que doivent les élèves concernés ; tout est tracé. */
@Roles('etablissement')
@Allow('fees.manage')
@Controller('school/fees')
export class FeesController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly audit: AuditService,
  ) {}

  @Allow('fees.collect')
  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<{
    year: string;
    fees: Fee[];
    classes: { id: string; name: string }[];
  }> {
    const sid = schoolOf(user);
    const { year } = await currentPeriod(this.db, sid);
    const rows = await this.db
      .select()
      .from(fees)
      .where(and(eq(fees.schoolId, sid), eq(fees.year, year)))
      .orderBy(asc(fees.dueOn), asc(fees.label));
    const targets = await this.db
      .select()
      .from(feeClasses)
      .where(eq(feeClasses.schoolId, sid));
    const groups = await this.db
      .select({ id: classes.id, name: classes.name })
      .from(classes)
      .where(eq(classes.schoolId, sid));
    return {
      year,
      classes: groups.sort((a, b) => compareClassNames(a.name, b.name)),
      fees: rows.map(({ id, label, amount, dueOn }) => ({
        id,
        year,
        label,
        amount,
        dueOn,
        classIds: targets
          .filter((row) => row.feeId === id)
          .map((row) => row.classId),
      })),
    };
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body({ schema: feeSchema }) { classIds, ...fee }: FeeInput,
  ) {
    const id = randomUUID();
    return this.write(
      user,
      ip,
      'create',
      id,
      { ...fee, classIds },
      async (tx, sid, year) => {
        await tx.insert(fees).values({ ...fee, id, schoolId: sid, year });
        await this.target(tx, sid, id, classIds);
        return { id };
      },
    );
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
    @Body({ schema: feeSchema }) { classIds, ...fee }: FeeInput,
  ) {
    return this.write(
      user,
      ip,
      'update',
      id,
      { ...fee, classIds },
      async (tx, sid, year) => {
        const [row] = await tx
          .update(fees)
          .set(fee)
          .where(this.current(sid, year, id))
          .returning({ id: fees.id });
        if (!row) throw new NotFoundException('Tarif introuvable.');
        await tx.delete(feeClasses).where(eq(feeClasses.feeId, id));
        await this.target(tx, sid, id, classIds);
        return row;
      },
    );
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('id') id: string,
  ) {
    return this.write(user, ip, 'delete', id, {}, async (tx, sid, year) => {
      const [row] = await tx
        .delete(fees)
        .where(this.current(sid, year, id))
        .returning({ id: fees.id });
      if (!row) throw new NotFoundException('Tarif introuvable.');
      return row;
    });
  }

  /** Seuls les tarifs de l'année en cours se modifient. */
  private current = (sid: string, year: string, id: string) =>
    and(eq(fees.id, id), eq(fees.schoolId, sid), eq(fees.year, year));

  private async target(
    tx: Executor,
    schoolId: string,
    feeId: string,
    asked: string[],
  ) {
    const ids = [...new Set(asked)];
    if (!ids.length) return;
    const own = await tx
      .select({ id: classes.id })
      .from(classes)
      .where(and(eq(classes.schoolId, schoolId), inArray(classes.id, ids)));
    if (own.length !== ids.length)
      throw new NotFoundException('Classe introuvable.');
    await tx
      .insert(feeClasses)
      .values(ids.map((classId) => ({ schoolId, feeId, classId })));
  }

  private async write<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string,
    details: Record<string, unknown>,
    fn: (tx: Executor, schoolId: string, year: string) => Promise<T>,
  ): Promise<T> {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    return this.audit.traced(
      {
        action: `fee.${action}`,
        resourceType: 'fee',
        resourceId: id,
        user,
        ip,
        details,
      },
      async () => {
        const { year } = await currentPeriod(this.db, sid);
        if (!year)
          throw new ConflictException(
            'Activez d’abord une année scolaire dans la configuration.',
          );
        return this.db.transaction(async (tx) => {
          const result = await fn(tx, sid, year);
          await syncStudentFees(tx, sid);
          return result;
        });
      },
    );
  }
}
