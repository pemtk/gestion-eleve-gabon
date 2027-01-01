import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNull,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  PENDING_LEAVE,
  type LeaveBalance,
  type LeaveCreditKind,
  type LeaveStatus,
  type MemberLeaves,
  type StaffLeave,
} from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import {
  staff,
  staffLeaveCredits,
  staffLeaves,
  users,
} from '../../db/schema.js';
import {
  inScope,
  StaffAccessService,
  type StaffScope,
} from '../staff-access.service.js';

/** Demandes traitées affichées dans la liste de l'école ; les plus anciennes restent sur la fiche de chacun. */
const RECENT_LEAVES = 200;
const EMPTY_BALANCE: LeaveBalance = {
  initial: 0,
  acquired: 0,
  adjusted: 0,
  taken: 0,
  remaining: 0,
};

/** Lecture des congés : demandes de l'école et solde de chaque personne, toujours recalculé à partir des mouvements. */
@Injectable()
export class StaffLeaveQueryService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
  ) {}

  async pendingCount(scope: StaffScope): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(staffLeaves)
      .innerJoin(staff, eq(staff.id, staffLeaves.staffId))
      .where(this.pending(scope));
    return row?.n ?? 0;
  }

  /** Demandes à traiter, puis les dernières traitées. */
  async ofSchool(scope: StaffScope): Promise<StaffLeave[]> {
    const [pending, recent] = await Promise.all([
      this.select(this.pending(scope)),
      this.select(
        and(
          inScope(scope),
          inArray(staffLeaves.status, ['Approuvé', 'Refusé', 'Annulé']),
        ),
        RECENT_LEAVES,
      ),
    ]);
    return [...pending, ...recent];
  }

  async ofMember(scope: StaffScope, staffId: string): Promise<MemberLeaves> {
    const member = await this.access.find(scope, staffId);
    const [leaves, credits, balances] = await Promise.all([
      this.select(eq(staffLeaves.staffId, member.id)),
      this.db
        .select({ credit: staffLeaveCredits, author: users.name })
        .from(staffLeaveCredits)
        .leftJoin(users, eq(users.id, staffLeaveCredits.authorId))
        .where(eq(staffLeaveCredits.staffId, member.id))
        .orderBy(desc(staffLeaveCredits.id)),
      this.balances([member.id]),
    ]);
    return {
      leaves,
      balance: balances.get(member.id) ?? EMPTY_BALANCE,
      credits: credits.map(({ credit, author }) => ({
        id: credit.id,
        at: credit.at.toISOString(),
        kind: credit.kind as LeaveCreditKind,
        days: Number(credit.days),
        note: credit.note,
        author,
      })),
    };
  }

  private pending(scope: StaffScope) {
    return and(
      inScope(scope),
      isNull(staff.archivedAt),
      inArray(staffLeaves.status, PENDING_LEAVE),
    );
  }

  private async select(
    where: SQL | undefined,
    limit?: number,
  ): Promise<StaffLeave[]> {
    const creator = alias(users, 'creator');
    const reviewer = alias(users, 'reviewer');
    const decider = alias(users, 'decider');
    const query = this.db
      .select({
        leave: staffLeaves,
        firstName: staff.firstName,
        lastName: staff.lastName,
        createdBy: creator.name,
        reviewedBy: reviewer.name,
        decidedBy: decider.name,
      })
      .from(staffLeaves)
      .innerJoin(staff, eq(staff.id, staffLeaves.staffId))
      .leftJoin(creator, eq(creator.id, staffLeaves.createdBy))
      .leftJoin(reviewer, eq(reviewer.id, staffLeaves.reviewedBy))
      .leftJoin(decider, eq(decider.id, staffLeaves.decidedBy))
      .where(where)
      .orderBy(desc(staffLeaves.startDate), desc(staffLeaves.id));
    const rows = await (limit ? query.limit(limit) : query);
    const balances = await this.balances([
      ...new Set(rows.map((row) => row.leave.staffId)),
    ]);
    return rows.map(({ leave, firstName, lastName, ...people }) => ({
      ...people,
      id: leave.id,
      staffId: leave.staffId,
      staffName: `${lastName} ${firstName}`,
      type: leave.type,
      deducts: leave.deducts,
      startDate: leave.startDate,
      endDate: leave.endDate,
      days: Number(leave.days),
      reason: leave.reason,
      status: leave.status as LeaveStatus,
      createdAt: leave.createdAt.toISOString(),
      decisionNote: leave.decisionNote,
      remaining: balances.get(leave.staffId)?.remaining ?? 0,
    }));
  }

  /** Solde de plusieurs personnes déjà vérifiées comme visibles. Les sommes sont faites en décimaux exacts par la base. */
  private async balances(
    staffIds: string[],
  ): Promise<Map<string, LeaveBalance>> {
    if (!staffIds.length) return new Map();
    const sum = (kind: LeaveCreditKind) =>
      sql<number>`coalesce((select sum(c.days) from staff_leave_credits c where c.staff_id = staff.id and c.kind = ${kind}), 0)`.mapWith(
        Number,
      );
    const rows = await this.db
      .select({
        id: staff.id,
        initial: sum('Solde initial'),
        acquired: sum('Droits acquis'),
        adjusted: sum('Régularisation'),
        taken:
          sql<number>`coalesce((select sum(l.days) from staff_leaves l where l.staff_id = staff.id and l.status = 'Approuvé' and l.deducts), 0)`.mapWith(
            Number,
          ),
      })
      .from(staff)
      .where(inArray(staff.id, staffIds));
    return new Map(
      rows.map(({ id, ...parts }) => [
        id,
        {
          ...parts,
          remaining:
            Math.round(
              (parts.initial + parts.acquired + parts.adjusted - parts.taken) *
                100,
            ) / 100,
        },
      ]),
    );
  }
}
