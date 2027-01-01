import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { and, eq, isNotNull } from 'drizzle-orm';
import { isAppCode } from '@sge/shared';
import { LIMITS, type Limit } from '../../common/rate-limiter.js';
import { DB, type Db } from '../../db/db.module.js';
import { twoStep } from '../../db/schema.js';
import { AuthThrottleService } from '../auth-throttle.service.js';
import { matchingStep } from './totp.js';
import { recoveryHash, unseal } from './two-step-crypto.js';

/** Vérification du second code : essais limités par compte, chaque code ne sert qu'une fois. */
@Injectable()
export class TwoStepVerifierService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly throttle: AuthThrottleService,
  ) {}

  async isEnabled(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: twoStep.userId })
      .from(twoStep)
      .where(and(eq(twoStep.userId, userId), isNotNull(twoStep.enabledAt)));
    return !!row;
  }

  /** Consomme un code ; indique s'il s'agissait d'un code de secours. 401 s'il est faux ou déjà utilisé. */
  consume(userId: string, code: string, ip?: string, pending = false) {
    const keys: [string, Limit][] = [[`2step:${userId}`, LIMITS.twoStep]];
    return this.throttle.guarded('two-step', keys, ip, () =>
      this.take(userId, code, pending),
    );
  }

  private take(userId: string, code: string, pending: boolean) {
    return this.db.transaction(async (tx) => {
      // Ligne verrouillée : deux connexions simultanées ne peuvent pas employer le même code.
      const [row] = await tx
        .select()
        .from(twoStep)
        .where(eq(twoStep.userId, userId))
        .for('update');
      const wrong = () =>
        new UnauthorizedException('Code incorrect ou déjà utilisé.');
      if (!row || !!row.enabledAt === pending) throw wrong();
      if (isAppCode(code)) {
        const secret = unseal(row.secret, userId);
        const step = secret && matchingStep(secret, code, row.lastStep);
        if (!step) throw wrong();
        await tx
          .update(twoStep)
          .set({ lastStep: step })
          .where(eq(twoStep.userId, userId));
        return { recovery: false };
      }
      const hash = recoveryHash(code, userId);
      if (!row.recoveryHashes.includes(hash)) throw wrong();
      await tx
        .update(twoStep)
        .set({ recoveryHashes: row.recoveryHashes.filter((h) => h !== hash) })
        .where(eq(twoStep.userId, userId));
      return { recovery: true };
    });
  }
}
