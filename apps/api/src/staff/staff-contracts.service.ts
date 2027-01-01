import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import {
  contractNeedsAction,
  contractState,
  todayIso,
  type ContractAlert,
  type ContractInput,
  type ContractType,
  type PayMode,
  type StaffContract,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../accounts/accounts.service.js';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isUniqueViolation } from '../db/errors.js';
import { getSetting } from '../db/settings.js';
import { staff, staffContracts } from '../db/schema.js';
import {
  inScope,
  StaffAccessService,
  type StaffScope,
} from './staff-access.service.js';

/** Contrats de travail : création, signature, rupture et suivi des échéances. */
@Injectable()
export class StaffContractsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
  ) {}

  /** Contrats d'une personne, montants compris : à n'appeler que d'une route qui trace la lecture. */
  async ofMember(scope: StaffScope, staffId: string): Promise<StaffContract[]> {
    await this.access.find(scope, staffId);
    const [rows, setting] = await Promise.all([
      this.db
        .select()
        .from(staffContracts)
        .where(
          and(
            eq(staffContracts.staffId, staffId),
            eq(staffContracts.schoolId, scope.schoolId),
          ),
        )
        .orderBy(
          desc(staffContracts.startDate),
          desc(staffContracts.createdAt),
        ),
      getSetting(this.db, scope.schoolId, 'staff'),
    ]);
    const today = todayIso();
    return rows.map(({ schoolId: _school, createdAt: _created, ...row }) => ({
      ...row,
      type: row.type as ContractType,
      payMode: row.payMode as PayMode,
      state: contractState(row, today, setting.contractAlertDays),
    }));
  }

  /** Contrats à traiter (à signer, bientôt finis ou finis sans suite), du plus urgent au moins urgent. Sans aucun montant. */
  async alerts(scope: StaffScope): Promise<ContractAlert[]> {
    const [rows, setting] = await Promise.all([
      this.db
        .select({
          id: staffContracts.id,
          staffId: staffContracts.staffId,
          firstName: staff.firstName,
          lastName: staff.lastName,
          reference: staffContracts.reference,
          type: staffContracts.type,
          signedOn: staffContracts.signedOn,
          startDate: staffContracts.startDate,
          endDate: staffContracts.endDate,
          terminatedOn: staffContracts.terminatedOn,
        })
        .from(staffContracts)
        .innerJoin(staff, eq(staff.id, staffContracts.staffId))
        .where(
          and(
            eq(staffContracts.schoolId, scope.schoolId),
            inScope(scope),
            isNull(staff.archivedAt),
          ),
        ),
      getSetting(this.db, scope.schoolId, 'staff'),
    ]);
    const today = todayIso();
    const lastStart = new Map<string, string>();
    for (const row of rows)
      if (
        !row.terminatedOn &&
        row.startDate > (lastStart.get(row.staffId) ?? '')
      )
        lastStart.set(row.staffId, row.startDate);
    return rows
      .map((row) => ({
        row,
        state: contractState(row, today, setting.contractAlertDays),
      }))
      .filter(({ row, state }) =>
        contractNeedsAction(
          state,
          (lastStart.get(row.staffId) ?? '') > row.startDate,
        ),
      )
      .sort((a, b) =>
        (a.row.endDate ?? a.row.startDate).localeCompare(
          b.row.endDate ?? b.row.startDate,
        ),
      )
      .map(({ row, state }) => ({
        id: row.id,
        staffId: row.staffId,
        staffName: `${row.firstName} ${row.lastName}`.trim(),
        reference: row.reference,
        type: row.type as ContractType,
        startDate: row.startDate,
        endDate: row.endDate ?? row.terminatedOn,
        state,
      }));
  }

  async alertCount(scope: StaffScope): Promise<number> {
    return (await this.alerts(scope)).length;
  }

  async create(
    user: AuthUser,
    scope: StaffScope,
    staffId: string,
    input: ContractInput,
  ) {
    try {
      return await this.db.transaction(async (tx) => {
        const member = await this.access.lockActive(tx, scope, staffId);
        const count = await tx.$count(
          staffContracts,
          eq(staffContracts.staffId, staffId),
        );
        const reference = input.reference || `${member.number}-C${count + 1}`;
        const [row] = await tx
          .insert(staffContracts)
          .values({
            ...input,
            // Un montant sans objet pour ce mode de rémunération n'est pas gardé.
            baseSalary: input.payMode === 'Horaire' ? null : input.baseSalary,
            hourlyRate: input.payMode === 'Mensuel' ? null : input.hourlyRate,
            reference,
            id: randomUUID(),
            schoolId: scope.schoolId,
            staffId,
          })
          .returning({ id: staffContracts.id });
        await this.access.log(tx, user, member, [
          { label: 'Contrat ajouté', to: `${input.type} · ${reference}` },
        ]);
        return { id: row!.id, reference };
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('Cette référence de contrat existe déjà.');
      throw e;
    }
  }

  async sign(user: AuthUser, scope: StaffScope, id: string, signedOn: string) {
    await this.change(user, scope, id, async (tx, contract) => {
      if (contract.signedOn)
        throw new ConflictException('Ce contrat est déjà signé.');
      if (signedOn > todayIso())
        throw new BadRequestException(
          'La date de signature ne peut pas être dans le futur.',
        );
      await tx
        .update(staffContracts)
        .set({ signedOn })
        .where(eq(staffContracts.id, id));
      return { label: 'Contrat signé', to: contract.reference };
    });
  }

  async terminate(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    { terminatedOn, reason }: { terminatedOn: string; reason: string },
  ) {
    await this.change(user, scope, id, async (tx, contract) => {
      if (!contract.signedOn)
        throw new ConflictException(
          'Ce contrat n’est pas signé : supprimez-le plutôt.',
        );
      if (contract.terminatedOn)
        throw new ConflictException('Ce contrat est déjà rompu.');
      if (
        terminatedOn < contract.startDate ||
        (contract.endDate && terminatedOn > contract.endDate)
      )
        throw new BadRequestException(
          'La date de rupture doit être comprise dans la durée du contrat.',
        );
      await tx
        .update(staffContracts)
        .set({ terminatedOn, endReason: reason })
        .where(eq(staffContracts.id, id));
      return { label: 'Contrat rompu', to: contract.reference, reason };
    });
  }

  /** Seul un contrat jamais signé peut être supprimé ; l'historique garde la trace de sa suppression. */
  async removeUnsigned(user: AuthUser, scope: StaffScope, id: string) {
    await this.change(user, scope, id, async (tx, contract) => {
      if (contract.signedOn)
        throw new ConflictException(
          'Un contrat signé ne se supprime pas : enregistrez sa rupture.',
        );
      await tx.delete(staffContracts).where(eq(staffContracts.id, id));
      return { label: 'Contrat non signé supprimé', from: contract.reference };
    });
  }

  private async change(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    fn: (
      tx: Executor,
      contract: typeof staffContracts.$inferSelect,
    ) => Promise<Parameters<StaffAccessService['log']>[3][number]>,
  ) {
    await this.db.transaction(async (tx) => {
      const [contract] = await tx
        .select()
        .from(staffContracts)
        .where(
          and(
            eq(staffContracts.id, id),
            eq(staffContracts.schoolId, scope.schoolId),
          ),
        )
        .for('update');
      if (!contract) throw new NotFoundException('Contrat introuvable.');
      const member = await this.access.lockActive(tx, scope, contract.staffId);
      await this.access.log(tx, user, member, [await fn(tx, contract)]);
    });
  }
}
