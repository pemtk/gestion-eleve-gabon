import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  between,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from 'drizzle-orm';
import {
  monthBounds,
  todayIso,
  type StaffAttendanceMark,
  type StaffAttendanceRow,
  type StaffAttendanceStatus,
  type StaffAttendanceSummary,
} from '@sge/shared';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { staff, staffAttendance, staffLeaves } from '../../db/schema.js';
import { inScope, type StaffScope } from '../staff-access.service.js';

const nameOf = (person: { firstName: string; lastName: string }) =>
  `${person.lastName} ${person.firstName}`;

/** Présences du personnel : feuille d'un jour, enregistrement et bilan d'un mois. */
@Injectable()
export class StaffAttendanceService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Personnel en poste, avec le pointage du jour s'il existe. */
  async sheet(scope: StaffScope, date: string): Promise<StaffAttendanceRow[]> {
    const [rows, leaves] = await Promise.all([
      this.db
        .select({ member: staff, mark: staffAttendance })
        .from(staff)
        .leftJoin(
          staffAttendance,
          and(
            eq(staffAttendance.staffId, staff.id),
            eq(staffAttendance.date, date),
          ),
        )
        .where(and(inScope(scope), isNull(staff.archivedAt)))
        .orderBy(asc(staff.lastName), asc(staff.firstName), asc(staff.number)),
      this.db
        .select({ staffId: staffLeaves.staffId })
        .from(staffLeaves)
        .where(
          and(
            eq(staffLeaves.schoolId, scope.schoolId),
            eq(staffLeaves.status, 'Approuvé'),
            lte(staffLeaves.startDate, date),
            gte(staffLeaves.endDate, date),
          ),
        ),
    ]);
    const away = new Set(leaves.map((leave) => leave.staffId));
    return rows.map(({ member, mark }) => ({
      staffId: member.id,
      number: member.number,
      name: nameOf(member),
      jobTitle: member.jobTitle,
      onLeave: away.has(member.id),
      status: (mark?.status ?? null) as StaffAttendanceStatus | null,
      minutes: mark?.minutes ?? null,
      justified: mark?.justified ?? false,
      note: mark?.note ?? '',
    }));
  }

  /** Enregistre la feuille d'un jour ; une personne hors de portée fait échouer l'ensemble. */
  async save(
    user: AuthUser,
    scope: StaffScope,
    date: string,
    marks: StaffAttendanceMark[],
  ): Promise<void> {
    if (date > todayIso())
      throw new BadRequestException('On ne pointe pas un jour à venir.');
    const ids = [...new Set(marks.map((mark) => mark.staffId))];
    if (ids.length !== marks.length)
      throw new BadRequestException('Une personne figure deux fois.');
    await this.db.transaction(async (tx) => {
      const known = await tx
        .select({ id: staff.id })
        .from(staff)
        .where(
          and(inScope(scope), isNull(staff.archivedAt), inArray(staff.id, ids)),
        );
      if (known.length !== ids.length)
        throw new NotFoundException('Dossier introuvable.');
      const cleared = marks.filter((mark) => !mark.status);
      if (cleared.length)
        await tx.delete(staffAttendance).where(
          and(
            eq(staffAttendance.date, date),
            inArray(
              staffAttendance.staffId,
              cleared.map((mark) => mark.staffId),
            ),
          ),
        );
      const values = marks.flatMap(({ status, ...mark }) =>
        status
          ? [
              {
                ...mark,
                status,
                date,
                schoolId: scope.schoolId,
                authorId: user.sub,
                updatedAt: new Date(),
              },
            ]
          : [],
      );
      if (!values.length) return;
      await tx
        .insert(staffAttendance)
        .values(values)
        .onConflictDoUpdate({
          target: [staffAttendance.staffId, staffAttendance.date],
          set: {
            status: sql`excluded.status`,
            minutes: sql`excluded.minutes`,
            justified: sql`excluded.justified`,
            note: sql`excluded.note`,
            authorId: sql`excluded.author_id`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    });
  }

  /** Bilan d'un mois, une ligne par personne en poste. */
  async month(
    scope: StaffScope,
    month: string,
  ): Promise<StaffAttendanceSummary[]> {
    const { from, to } = monthBounds(month);
    const { status, justified, minutes } = staffAttendance;
    const days = (value: StaffAttendanceStatus) =>
      sql<number>`count(*) filter (where ${status} = ${value})`.mapWith(Number);
    const rows = await this.db
      .select({
        staffId: staff.id,
        number: staff.number,
        firstName: staff.firstName,
        lastName: staff.lastName,
        present: days('Présent'),
        absent: days('Absent'),
        unjustified:
          sql<number>`count(*) filter (where ${status} = 'Absent' and not ${justified})`.mapWith(
            Number,
          ),
        late: days('Retard'),
        leftEarly: days('Départ anticipé'),
        permission: days('Permission'),
        lostMinutes:
          sql<number>`coalesce(sum(${minutes}) filter (where not ${justified}), 0)`.mapWith(
            Number,
          ),
      })
      .from(staff)
      .leftJoin(
        staffAttendance,
        and(
          eq(staffAttendance.staffId, staff.id),
          between(staffAttendance.date, from, to),
        ),
      )
      .where(and(inScope(scope), isNull(staff.archivedAt)))
      .groupBy(staff.id)
      .orderBy(asc(staff.lastName), asc(staff.firstName), asc(staff.number));
    return rows.map(({ firstName, lastName, ...row }) => ({
      ...row,
      name: nameOf({ firstName, lastName }),
    }));
  }
}
