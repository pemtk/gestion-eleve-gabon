import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { BankDetails, BankKind, StaffBankDetails } from '@sge/shared';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { staffBankDetails } from '../db/schema.js';
import { StaffAccessService, type StaffScope } from './staff-access.service.js';

/** Coordonnées bancaires d'une personne. L'historique dit qu'elles ont changé, jamais leur contenu. */
@Injectable()
export class StaffBankService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
  ) {}

  async of(
    scope: StaffScope,
    staffId: string,
  ): Promise<StaffBankDetails | null> {
    const member = await this.access.find(scope, staffId);
    const [row] = await this.db
      .select()
      .from(staffBankDetails)
      .where(eq(staffBankDetails.staffId, member.id));
    if (!row) return null;
    const { kind, institution, holder, number, updatedAt } = row;
    return {
      kind: kind as BankKind,
      institution,
      holder,
      number,
      updatedAt: updatedAt.toISOString(),
    };
  }

  async save(
    user: AuthUser,
    scope: StaffScope,
    staffId: string,
    details: BankDetails,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const member = await this.access.lockActive(tx, scope, staffId);
      const values = { ...details, updatedAt: new Date() };
      await tx
        .insert(staffBankDetails)
        .values({ ...values, staffId: member.id, schoolId: member.schoolId })
        .onConflictDoUpdate({ target: staffBankDetails.staffId, set: values });
      await this.access.log(tx, user, member, [
        { label: 'Coordonnées bancaires enregistrées' },
      ]);
    });
  }

  /** Possible aussi après un départ : ces données ne se gardent pas sans raison. */
  async remove(
    user: AuthUser,
    scope: StaffScope,
    staffId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const member = await this.access.find(scope, staffId, tx);
      const removed = await tx
        .delete(staffBankDetails)
        .where(eq(staffBankDetails.staffId, member.id))
        .returning({ id: staffBankDetails.staffId });
      if (removed.length)
        await this.access.log(tx, user, member, [
          { label: 'Coordonnées bancaires supprimées' },
        ]);
    });
  }
}
