import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { initials } from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import { isUniqueViolation } from '../db/errors.js';
import { pushTokens, refreshTokens, twoStep, users } from '../db/schema.js';
import { AccountsService, type Executor } from './accounts.service.js';

/** Numéro d'un compte fermé : l'ancien redevient libre, pour que la personne puisse être inscrite ailleurs. */
const closedPhone = (userId: string) => `ferme:${userId}`;

/** Vie d'un compte après sa création : correction du nom ou du numéro, fermeture (départ), réouverture, désactivation. */
@Injectable()
export class AccountLifecycleService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
  ) {}

  /** Nouveau nom ou numéro ; renvoie le numéro enregistré (format international). Le numéro est l'identifiant de connexion. */
  async update(
    userId: string,
    next: { name: string; phone: string; schoolId: string },
    ex: Executor = this.db,
  ): Promise<string> {
    const phone = await this.accounts.internationalPhone(
      next.phone,
      next.schoolId,
      ex,
    );
    await this.save(ex, userId, {
      phone,
      name: next.name.trim(),
      initials: initials(next.name),
    });
    return phone;
  }

  /** Départ : plus aucune connexion, numéro libéré, historique conservé. */
  async close(userId: string, ex: Executor = this.db) {
    await this.save(ex, userId, {
      phone: closedPhone(userId),
      disabledAt: new Date(),
    });
    await this.signOut(userId, ex);
  }

  /**
   * Retrait du téléphone : le compte se ferme et le numéro est libéré (souvent celui d'un parent). Le mot de passe part avec,
   * pour que l'ancien utilisateur n'entre pas dans le compte si un nouveau numéro le rouvre.
   */
  async detach(userId: string, ex: Executor = this.db) {
    await this.close(userId, ex);
    await ex
      .update(users)
      .set({ passwordHash: null, activated: false })
      .where(eq(users.id, userId));
    await ex.delete(twoStep).where(eq(twoStep.userId, userId));
  }

  /** Retour d'une personne partie ; refusé si son numéro sert entre-temps à un autre compte. */
  async reopen(userId: string, phone: string, ex: Executor = this.db) {
    await this.save(ex, userId, { phone, disabledAt: null });
  }

  /** Désactivation par l'administrateur : réversible, le numéro reste réservé. */
  async setDisabled(userId: string, disabled: boolean) {
    await this.save(this.db, userId, {
      disabledAt: disabled ? new Date() : null,
    });
    if (disabled) await this.signOut(userId, this.db);
  }

  private async save(
    ex: Executor,
    userId: string,
    set: Partial<typeof users.$inferInsert>,
  ) {
    try {
      await ex.update(users).set(set).where(eq(users.id, userId));
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('Un compte existe déjà avec ce numéro.');
      throw e;
    }
  }

  private async signOut(userId: string, ex: Executor) {
    await ex
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)),
      );
    await ex.delete(pushTokens).where(eq(pushTokens.userId, userId));
  }
}
