import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import type {
  SchoolAccessRow,
  SchoolPermission,
  schoolAccessInviteSchema,
  schoolAccessSchema,
} from '@sge/shared';
import { SCHOOL_PERMISSION_KEYS } from '@sge/shared';
import type { z } from 'zod';
import {
  AccountsService,
  type Executor,
} from '../../accounts/accounts.service.js';
import { RefreshTokens } from '../../auth/refresh-tokens.service.js';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { LicenseSeatsService } from '../../licensing/license-seats.service.js';
import { isForeignKeyViolation } from '../../db/errors.js';
import { campuses, schoolAccess, users } from '../../db/schema.js';

/** Comptes de l'espace établissement : liste, invitation, changement de droits, retrait et rétablissement. */
@Injectable()
export class SchoolAccessService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
    private readonly refresh: RefreshTokens,
    private readonly seats: LicenseSeatsService,
  ) {}

  async list(user: AuthUser, schoolId: string): Promise<SchoolAccessRow[]> {
    const rows = await this.db
      .select({ account: users, access: schoolAccess, campus: campuses.name })
      .from(users)
      .leftJoin(schoolAccess, eq(schoolAccess.userId, users.id))
      .leftJoin(campuses, eq(campuses.id, schoolAccess.campusId))
      .where(and(eq(users.schoolId, schoolId), eq(users.role, 'etablissement')))
      .orderBy(asc(users.name));
    return rows.map(({ account, access, campus }) => ({
      id: account.id,
      name: account.name,
      phone: account.phone,
      profile: access?.profile ?? 'Direction',
      permissions: access
        ? (access.permissions as SchoolPermission[])
        : [...SCHOOL_PERMISSION_KEYS],
      campusId: access?.campusId ?? null,
      campus,
      status: access?.revokedAt
        ? 'Retiré'
        : account.activated
          ? 'Activé'
          : 'Invitation envoyée',
      editable: !!access && account.id !== user.sub,
    }));
  }

  async invite(
    schoolId: string,
    { name, phone, ...access }: z.infer<typeof schoolAccessInviteSchema>,
  ): Promise<{ id: string; smsSent: boolean }> {
    const account = await this.guarded(() =>
      this.db.transaction(async (tx) => {
        const created = await this.accounts.create(
          {
            role: 'etablissement',
            name,
            phone,
            schoolId,
            title: access.profile,
          },
          tx,
        );
        await tx
          .insert(schoolAccess)
          .values({ ...access, userId: created.id, schoolId });
        return created;
      }),
    );
    return { id: account.id, smsSent: await this.accounts.invite(account) };
  }

  async update(
    user: AuthUser,
    schoolId: string,
    id: string,
    access: z.infer<typeof schoolAccessSchema>,
  ): Promise<void> {
    await this.guarded(() =>
      this.db.transaction(async (tx) => {
        await this.lock(tx, user, schoolId, id);
        await tx
          .update(schoolAccess)
          .set(access)
          .where(eq(schoolAccess.userId, id));
        await tx
          .update(users)
          .set({ title: access.profile })
          .where(eq(users.id, id));
      }),
    );
  }

  /** Retire l'accès tout de suite : requêtes refusées et sessions fermées sur tous les appareils. */
  async revoke(user: AuthUser, schoolId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, user, schoolId, id);
      if (row.revokedAt)
        throw new ConflictException('Cet accès est déjà retiré.');
      await tx
        .update(schoolAccess)
        .set({ revokedAt: new Date() })
        .where(eq(schoolAccess.userId, id));
    });
    await this.refresh.revokeAll(id);
  }

  async restore(user: AuthUser, schoolId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, user, schoolId, id);
      if (!row.revokedAt)
        throw new ConflictException('Cet accès est déjà ouvert.');
      await this.seats.assertFree('etablissement', tx);
      await tx
        .update(schoolAccess)
        .set({ revokedAt: null })
        .where(eq(schoolAccess.userId, id));
    });
  }

  async resend(user: AuthUser, schoolId: string, id: string): Promise<void> {
    const row = await this.lock(this.db, user, schoolId, id);
    const [account] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, id));
    if (row.revokedAt || !account || account.activated)
      throw new ConflictException(
        'Cette personne n’a pas d’invitation en attente.',
      );
    await this.accounts.reinvite(account);
  }

  /** Accès modifiable de l'école : ni celui d'une autre école, ni la direction d'origine, ni le sien. */
  private async lock(
    ex: Executor,
    user: AuthUser,
    schoolId: string,
    id: string,
  ) {
    if (id === user.sub)
      throw new ForbiddenException(
        'Vous ne pouvez pas modifier votre propre accès.',
      );
    const [row] = await ex
      .select()
      .from(schoolAccess)
      .where(
        and(eq(schoolAccess.userId, id), eq(schoolAccess.schoolId, schoolId)),
      )
      .for('update');
    if (!row) throw new NotFoundException('Accès introuvable.');
    return row;
  }

  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (isForeignKeyViolation(e))
        throw new BadRequestException('Campus introuvable.');
      throw e;
    }
  }
}
