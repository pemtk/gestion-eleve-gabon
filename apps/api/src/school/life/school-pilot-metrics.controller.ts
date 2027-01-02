import { todayIso } from '@sge/shared';
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { and, eq, gte, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import {
  attendanceRecords,
  classes,
  evaluations,
  notificationReads,
  notifications,
  studentParents,
  students,
  teachers,
} from '../../db/schema.js';

/** Jours ouvrés (lun–ven) entre deux dates incluses, au format ISO. */
function weekdays(since: string, until: string): number {
  let n = 0;
  const d = new Date(`${since}T00:00:00Z`);
  const end = new Date(`${until}T00:00:00Z`);
  for (; d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.getUTCDay();
    if (day >= 1 && day <= 5) n++;
  }
  return n;
}

const pct = (part: number, total: number) =>
  total === 0 ? null : Math.round((part / total) * 1000) / 1000;

/**
 * Indicateurs du pilote (grille de mesure A et B) : adoption par les enseignants
 * et usage par les familles, sur les `days` derniers jours.
 * A3 (délai de saisie) n'est pas mesurable : `attendance_records` n'a pas d'horodatage de saisie.
 */
@Roles('etablissement')
@Controller('school')
export class SchoolPilotMetricsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get('pilot-metrics')
  async metrics(@CurrentUser() user: AuthUser, @Query('days') raw?: string) {
    const sid = schoolOf(user);
    const days = Math.min(365, Math.max(7, Number(raw) || 30));
    const since = new Date(Date.now() - days * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const today = todayIso();
    const sinceTs = new Date(`${since}T00:00:00Z`);

    // --- Effectifs de référence ---
    const [schoolTeachers, schoolClasses, schoolStudents] = await Promise.all([
      this.db
        .select({ id: teachers.id, userId: teachers.userId })
        .from(teachers)
        .where(and(eq(teachers.schoolId, sid), isNotNull(teachers.userId))),
      this.db
        .select({ id: classes.id })
        .from(classes)
        .where(eq(classes.schoolId, sid)),
      this.db
        .select({ id: students.id })
        .from(students)
        .where(and(eq(students.schoolId, sid), isNull(students.leftOn))),
    ]);

    // --- A : adoption enseignants ---
    const [activeByCall, activeByGrade, callDays, coveredClasses] =
      await Promise.all([
        this.db
          .selectDistinct({ u: attendanceRecords.takenBy })
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.schoolId, sid),
              gte(attendanceRecords.date, since),
              isNotNull(attendanceRecords.takenBy),
            ),
          ),
        this.db
          .selectDistinct({ t: evaluations.teacherId })
          .from(evaluations)
          .where(
            and(
              eq(evaluations.schoolId, sid),
              gte(evaluations.createdAt, sinceTs),
              isNotNull(evaluations.teacherId),
            ),
          ),
        this.db
          .selectDistinct({ d: attendanceRecords.date })
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.schoolId, sid),
              gte(attendanceRecords.date, since),
            ),
          ),
        this.db
          .selectDistinct({ c: attendanceRecords.classId })
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.schoolId, sid),
              gte(attendanceRecords.date, since),
            ),
          ),
      ]);

    const callerIds = new Set(activeByCall.map((r) => r.u));
    const graderIds = new Set(activeByGrade.map((r) => r.t));
    const activeTeachers = schoolTeachers.filter(
      (t) => callerIds.has(t.userId) || graderIds.has(t.id),
    ).length;

    // --- B : usage des familles ---
    const linked = await this.db
      .select({
        studentId: studentParents.studentId,
        parentUserId: studentParents.parentUserId,
      })
      .from(studentParents)
      .innerJoin(students, eq(students.id, studentParents.studentId))
      .where(
        and(
          eq(students.schoolId, sid),
          isNull(students.leftOn),
          isNotNull(studentParents.parentUserId),
        ),
      );

    const linkedStudents = new Set(linked.map((r) => r.studentId)).size;
    const parentIds = [...new Set(linked.map((r) => r.parentUserId!))];

    let notifSent = 0;
    let notifRead = 0;
    if (parentIds.length) {
      const sent = await this.db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            inArray(notifications.userId, parentIds),
            gte(notifications.createdAt, sinceTs),
          ),
        );
      notifSent = sent.length;
      if (notifSent) {
        const [r] = await this.db
          .select({ n: sql<number>`count(*)::int` })
          .from(notificationReads)
          .where(
            and(
              inArray(
                notificationReads.notificationId,
                sent.map((n) => n.id),
              ),
              inArray(notificationReads.userId, parentIds),
            ),
          );
        notifRead = r?.n ?? 0;
      }
    }

    const openDays = weekdays(since, today);
    return {
      period: { days, since, until: today },
      teachers: {
        activatedAccounts: schoolTeachers.length,
        activeInPeriod: activeTeachers,
        activeRate: pct(activeTeachers, schoolTeachers.length),
        callDays: callDays.length,
        weekdaysInPeriod: openDays,
        callDayRate: pct(callDays.length, openDays),
        classesTotal: schoolClasses.length,
        classesCovered: coveredClasses.length,
        classesCoveredRate: pct(coveredClasses.length, schoolClasses.length),
      },
      families: {
        students: schoolStudents.length,
        studentsWithLinkedParent: linkedStudents,
        linkedRate: pct(linkedStudents, schoolStudents.length),
        parentsLinked: parentIds.length,
        notificationsSent: notifSent,
        notificationsRead: notifRead,
        readRate: pct(notifRead, notifSent),
      },
    };
  }
}
