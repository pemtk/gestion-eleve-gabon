import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import {
  leaveDays,
  type LeaveCreditInput,
  type LeaveInput,
  type LeaveStatus,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../../accounts/accounts.service.js';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { getLeaveRules, getSetting } from '../../db/settings.js';
import { staff, staffLeaveCredits, staffLeaves } from '../../db/schema.js';
import {
  inScope,
  StaffAccessService,
  type StaffRecord,
  type StaffScope,
} from '../staff-access.service.js';

type LeaveRecord = typeof staffLeaves.$inferSelect;
const period = (leave: { startDate: string; endDate: string }) =>
  `${leave.startDate} au ${leave.endDate}`;

/** Demandes de congé : enregistrement, vérification, décision, et mouvements du solde. Le dossier est verrouillé pendant chaque étape. */
@Injectable()
export class StaffLeaveService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
  ) {}

  async request(
    user: AuthUser,
    scope: StaffScope,
    staffId: string,
    input: LeaveInput,
  ): Promise<{ id: string }> {
    const settings = await getLeaveRules(this.db, scope.schoolId);
    const type = settings.types.find((known) => known.name === input.type);
    if (!type) throw new BadRequestException('Type de congé inconnu.');
    const days = leaveDays(
      input.startDate,
      input.endDate,
      settings.workingDays,
      settings.holidays,
    );
    if (!days)
      throw new BadRequestException(
        'Cette période ne contient aucun jour travaillé.',
      );
    return this.db.transaction(async (tx) => {
      const member = await this.access.lockActive(tx, scope, staffId);
      const [overlap] = await tx
        .select({ id: staffLeaves.id })
        .from(staffLeaves)
        .where(
          and(
            eq(staffLeaves.staffId, member.id),
            inArray(staffLeaves.status, ['Demandé', 'Vérifié', 'Approuvé']),
            lte(staffLeaves.startDate, input.endDate),
            gte(staffLeaves.endDate, input.startDate),
          ),
        )
        .limit(1);
      if (overlap)
        throw new ConflictException(
          'Un autre congé de cette personne couvre déjà une partie de ces dates.',
        );
      const id = randomUUID();
      await tx.insert(staffLeaves).values({
        ...input,
        id,
        schoolId: scope.schoolId,
        staffId: member.id,
        deducts: type.deducts,
        unpaid: type.unpaid ?? false,
        days: String(days),
        createdBy: user.sub,
      });
      return { id };
    });
  }

  review(user: AuthUser, scope: StaffScope, id: string): Promise<void> {
    return this.step(scope, id, async (tx, leave) => {
      this.assertStatus(leave, ['Demandé']);
      await this.set(tx, leave, {
        status: 'Vérifié',
        reviewedBy: user.sub,
        reviewedAt: new Date(),
      });
    });
  }

  async approve(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    note: string,
  ): Promise<void> {
    const { reviewRequired } = await getSetting(
      this.db,
      scope.schoolId,
      'leave',
    );
    await this.step(scope, id, async (tx, leave, member) => {
      this.assertStatus(leave, ['Demandé', 'Vérifié']);
      if (reviewRequired && leave.status !== 'Vérifié')
        throw new ConflictException(
          'Cette demande doit d’abord être vérifiée.',
        );
      await this.decide(tx, user, leave, 'Approuvé', note);
      await this.access.log(tx, user, member, [
        { label: 'Congé approuvé', to: period(leave) },
      ]);
    });
  }

  refuse(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    note: string,
  ): Promise<void> {
    return this.step(scope, id, async (tx, leave) => {
      this.assertStatus(leave, ['Demandé', 'Vérifié']);
      await this.decide(tx, user, leave, 'Refusé', note);
    });
  }

  /** Annule une demande ou un congé approuvé : ses jours reviennent alors au solde. */
  cancel(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    note: string,
    from: LeaveStatus[] = ['Demandé', 'Vérifié', 'Approuvé'],
  ): Promise<void> {
    return this.step(scope, id, async (tx, leave, member) => {
      this.assertStatus(leave, from);
      await this.decide(tx, user, leave, 'Annulé', note);
      if (leave.status === 'Approuvé')
        await this.access.log(tx, user, member, [
          { label: 'Congé annulé', from: period(leave) },
        ]);
    });
  }

  /** Ajoute des jours au solde d'une personne, ou de tout le personnel visible en poste. */
  async credit(
    user: AuthUser,
    scope: StaffScope,
    { staffId, ...input }: LeaveCreditInput,
  ): Promise<{ count: number }> {
    return this.db.transaction(async (tx) => {
      const people = staffId
        ? [await this.access.lockActive(tx, scope, staffId)]
        : await tx
            .select()
            .from(staff)
            .where(and(inScope(scope), isNull(staff.archivedAt)));
      if (!people.length)
        throw new BadRequestException('Aucun dossier en poste.');
      await tx.insert(staffLeaveCredits).values(
        people.map((person) => ({
          ...input,
          schoolId: scope.schoolId,
          staffId: person.id,
          authorId: user.sub,
        })),
      );
      return { count: people.length };
    });
  }

  private async step(
    scope: StaffScope,
    id: string,
    change: (
      tx: Executor,
      leave: LeaveRecord,
      member: StaffRecord,
    ) => Promise<void>,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [found] = await tx
        .select({ staffId: staffLeaves.staffId })
        .from(staffLeaves)
        .where(
          and(eq(staffLeaves.id, id), eq(staffLeaves.schoolId, scope.schoolId)),
        );
      if (!found) throw new NotFoundException('Congé introuvable.');
      const member = await this.access.lockActive(tx, scope, found.staffId);
      // Relu une fois le dossier verrouillé : deux décisions simultanées ne passent jamais toutes les deux.
      const [leave] = await tx
        .select()
        .from(staffLeaves)
        .where(eq(staffLeaves.id, id));
      if (!leave) throw new NotFoundException('Congé introuvable.');
      await change(tx, leave, member);
    });
  }

  private assertStatus(leave: LeaveRecord, allowed: LeaveStatus[]) {
    if (!allowed.includes(leave.status as LeaveStatus))
      throw new ConflictException(
        `Cette demande est déjà au statut « ${leave.status} ».`,
      );
  }

  private decide(
    tx: Executor,
    user: AuthUser,
    leave: LeaveRecord,
    status: LeaveStatus,
    decisionNote: string,
  ) {
    return this.set(tx, leave, {
      status,
      decisionNote,
      decidedBy: user.sub,
      decidedAt: new Date(),
    });
  }

  private async set(
    tx: Executor,
    leave: LeaveRecord,
    values: Partial<LeaveRecord>,
  ) {
    await tx
      .update(staffLeaves)
      .set(values)
      .where(eq(staffLeaves.id, leave.id));
  }
}
