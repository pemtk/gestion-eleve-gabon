import {
  and,
  asc,
  between,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  or,
} from 'drizzle-orm';
import {
  leaveDays,
  payableTeacher,
  sessionMinutes,
  todayIso,
  type SessionStatus,
} from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import { getLeaveRules } from '../db/settings.js';
import {
  staff,
  staffAttendance,
  staffContracts,
  staffLeaves,
  teachingSessions,
} from '../db/schema.js';

/* Données du mois reprises par le calcul de la paie : contrats, heures validées et absences. */

/** Contrats signés en vigueur pendant le mois, le plus récent en premier pour chaque personne. */
export async function monthContracts(
  tx: Executor,
  schoolId: string,
  from: string,
  to: string,
) {
  const rows = await tx
    .select({ member: staff, contract: staffContracts })
    .from(staffContracts)
    .innerJoin(staff, eq(staff.id, staffContracts.staffId))
    .where(
      and(
        eq(staffContracts.schoolId, schoolId),
        isNotNull(staffContracts.signedOn),
        lte(staffContracts.startDate, to),
        or(isNull(staffContracts.endDate), gte(staffContracts.endDate, from)),
        or(
          isNull(staffContracts.terminatedOn),
          gte(staffContracts.terminatedOn, from),
        ),
        or(isNull(staff.leftOn), gte(staff.leftOn, from)),
      ),
    )
    .orderBy(
      asc(staff.lastName),
      asc(staff.firstName),
      desc(staffContracts.startDate),
      desc(staffContracts.createdAt),
    );
  const byPerson = new Map<string, typeof rows>();
  for (const row of rows)
    byPerson.set(row.member.id, [...(byPerson.get(row.member.id) ?? []), row]);
  return byPerson;
}

/** Minutes validées et cours donnés mais non validés, par enseignant (le remplaçant s'il y en a un). */
export async function monthHours(
  tx: Executor,
  schoolId: string,
  from: string,
  to: string,
) {
  const today = todayIso();
  const sessions = await tx
    .select()
    .from(teachingSessions)
    .where(
      and(
        eq(teachingSessions.schoolId, schoolId),
        between(teachingSessions.date, from, to),
      ),
    );
  const totals = new Map<string, { validated: number; pending: number }>();
  for (const session of sessions) {
    const payee = payableTeacher(
      { ...session, status: session.status as SessionStatus },
      today,
    );
    if (!payee) continue;
    const total = totals.get(payee) ?? { validated: 0, pending: 0 };
    if (session.validatedAt) total.validated += sessionMinutes(session);
    else total.pending += 1;
    totals.set(payee, total);
  }
  return totals;
}

/** Jours non payés : congés sans solde approuvés et absences non justifiées pointées, sans compter un jour deux fois. */
export async function monthAbsences(
  tx: Executor,
  schoolId: string,
  from: string,
  to: string,
) {
  const { workingDays, holidays } = await getLeaveRules(tx, schoolId);
  const leaves = await tx
    .select()
    .from(staffLeaves)
    .where(
      and(
        eq(staffLeaves.schoolId, schoolId),
        eq(staffLeaves.status, 'Approuvé'),
        lte(staffLeaves.startDate, to),
        gte(staffLeaves.endDate, from),
      ),
    );
  const absent = await tx
    .select({ staffId: staffAttendance.staffId, date: staffAttendance.date })
    .from(staffAttendance)
    .where(
      and(
        eq(staffAttendance.schoolId, schoolId),
        eq(staffAttendance.status, 'Absent'),
        eq(staffAttendance.justified, false),
        between(staffAttendance.date, from, to),
      ),
    );
  const days = new Map<string, { unpaidLeave: number; absent: number }>();
  const of = (staffId: string) => {
    const entry = days.get(staffId) ?? { unpaidLeave: 0, absent: 0 };
    days.set(staffId, entry);
    return entry;
  };
  for (const leave of leaves.filter((row) => row.unpaid))
    of(leave.staffId).unpaidLeave += leaveDays(
      leave.startDate > from ? leave.startDate : from,
      leave.endDate < to ? leave.endDate : to,
      workingDays,
      holidays,
    );
  for (const { staffId, date } of absent) {
    const onLeave = leaves.some(
      (leave) =>
        leave.staffId === staffId &&
        leave.startDate <= date &&
        leave.endDate >= date,
    );
    if (!onLeave) of(staffId).absent += 1;
  }
  return days;
}
