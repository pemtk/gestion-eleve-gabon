import { Inject, Injectable } from '@nestjs/common';
import { and, asc, between, eq, gte, isNotNull, lte, sql } from 'drizzle-orm';
import { monthsBetween, type StaffAttendanceStatus } from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import { staff, staffAttendance, staffLeaves } from '../../db/schema.js';
import { TeachingHoursService } from '../time/teaching-hours.service.js';
import {
  columnsOf,
  fullName,
  inReport,
  totalsOf,
  type ReportContext,
  type ReportTable,
} from './report-context.js';

/** Minutes en heures, à deux décimales. */
const inHours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

/** Rapports sur le temps : présences, congés et heures de cours. */
@Injectable()
export class TimeReportsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly hours: TeachingHoursService,
  ) {}

  /** Personnes pointées au moins une fois sur la période : un jour sans pointage n'est jamais compté présent. */
  async attendance(context: ReportContext): Promise<ReportTable> {
    const { status, justified, minutes } = staffAttendance;
    const days = (value: StaffAttendanceStatus) =>
      sql<number>`count(*) filter (where ${status} = ${value})`.mapWith(Number);
    const rows = await this.db
      .select({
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
        lost: sql<number>`coalesce(sum(${minutes}) filter (where not ${justified}), 0)`.mapWith(
          Number,
        ),
      })
      .from(staff)
      .innerJoin(staffAttendance, eq(staffAttendance.staffId, staff.id))
      .where(
        and(
          inReport(context),
          between(staffAttendance.date, context.from, context.to),
        ),
      )
      .groupBy(staff.id)
      .orderBy(asc(staff.lastName), asc(staff.firstName), asc(staff.number));
    const columns = columnsOf(
      ['Matricule', 'text'],
      ['Nom', 'text'],
      ['Présent', 'number'],
      ['Absent', 'number'],
      ['Dont non justifié', 'number'],
      ['Retards', 'number'],
      ['Départs anticipés', 'number'],
      ['Permissions', 'number'],
      ['Heures perdues', 'number'],
    );
    const values = rows.map((row) => [
      row.number,
      fullName(row),
      row.present,
      row.absent,
      row.unjustified,
      row.late,
      row.leftEarly,
      row.permission,
      inHours(row.lost),
    ]);
    return {
      columns,
      rows: values,
      totals: totalsOf(columns, values, [2, 3, 4, 5, 6, 7, 8]),
    };
  }

  async leaves(context: ReportContext): Promise<ReportTable> {
    const rows = await this.db
      .select({ member: staff, leave: staffLeaves })
      .from(staffLeaves)
      .innerJoin(staff, eq(staff.id, staffLeaves.staffId))
      .where(
        and(
          inReport(context),
          eq(staffLeaves.status, 'Approuvé'),
          lte(staffLeaves.startDate, context.to),
          gte(staffLeaves.endDate, context.from),
        ),
      )
      .orderBy(asc(staffLeaves.startDate), asc(staff.lastName));
    const columns = columnsOf(
      ['Matricule', 'text'],
      ['Nom', 'text'],
      ['Type', 'text'],
      ['Premier jour', 'date'],
      ['Dernier jour', 'date'],
      ['Jours décomptés', 'number'],
    );
    const values = rows.map(({ member, leave }) => [
      member.number,
      fullName(member),
      leave.type,
      leave.startDate,
      leave.endDate,
      Number(leave.days),
    ]);
    return { columns, rows: values, totals: totalsOf(columns, values, [5]) };
  }

  /** Heures par enseignant. Un filtre de campus, département ou catégorie ne garde que ceux qui ont un dossier. */
  async teaching(context: ReportContext): Promise<ReportTable> {
    const { filter, scope } = context;
    const filtered =
      scope.campusId ??
      filter.campusId ??
      filter.departmentId ??
      filter.category;
    const kept = filtered
      ? new Set(
          (
            await this.db
              .select({ id: staff.teacherId })
              .from(staff)
              .where(and(inReport(context), isNotNull(staff.teacherId)))
          ).map((row) => row.id),
        )
      : null;
    const totals = new Map<
      string,
      { name: string; planned: number; done: number; validated: number }
    >();
    for (const month of monthsBetween(filter.from, filter.to))
      for (const row of (await this.hours.month(scope.schoolId, month)).rows) {
        if (kept && !kept.has(row.teacherId)) continue;
        const sum = totals.get(row.teacherId);
        totals.set(row.teacherId, {
          name: row.name,
          planned: (sum?.planned ?? 0) + row.planned,
          done: (sum?.done ?? 0) + row.done,
          validated: (sum?.validated ?? 0) + row.validated,
        });
      }
    const columns = columnsOf(
      ['Enseignant', 'text'],
      ['Heures prévues', 'number'],
      ['Heures réalisées', 'number'],
      ['Heures validées (à payer)', 'number'],
    );
    const values = [...totals.values()]
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((row) => [
        row.name,
        inHours(row.planned),
        inHours(row.done),
        inHours(row.validated),
      ]);
    return {
      columns,
      rows: values,
      totals: totalsOf(columns, values, [1, 2, 3]),
    };
  }
}
