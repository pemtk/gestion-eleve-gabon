import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { eq, isNull } from 'drizzle-orm';
import type { TwoStepSetup, TwoStepStatus } from '@sge/shared';
import type { AuthUser } from '../../common/auth.js';
import { LIMITS } from '../../common/rate-limiter.js';
import { DB, type Db } from '../../db/db.module.js';
import { twoStep, users } from '../../db/schema.js';
import { AuthThrottleService } from '../auth-throttle.service.js';
import { verifyPassword } from '../password.js';
import { base32, newSecret } from './totp.js';
import { newRecoveryCodes, recoveryHash, seal } from './two-step-crypto.js';
import { TwoStepVerifierService } from './two-step-verifier.service.js';

/** Réglage de la connexion en deux étapes par le titulaire du compte : activation, codes de secours, désactivation. */
@Injectable()
export class TwoStepService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly throttle: AuthThrottleService,
    private readonly verifier: TwoStepVerifierService,
  ) {}

  async status(user: AuthUser): Promise<TwoStepStatus> {
    const [row] = await this.db
      .select({
        passwordHash: users.passwordHash,
        enabledAt: twoStep.enabledAt,
        recoveryHashes: twoStep.recoveryHashes,
      })
      .from(users)
      .leftJoin(twoStep, eq(twoStep.userId, users.id))
      .where(eq(users.id, user.sub));
    const enabledAt = row?.enabledAt ?? null;
    return {
      enabled: !!enabledAt,
      since: enabledAt?.toISOString().slice(0, 10) ?? null,
      recoveryCodesLeft: enabledAt ? (row?.recoveryHashes?.length ?? 0) : 0,
      hasPassword: !!row?.passwordHash,
    };
  }

  /** Nouvelle clé, sans effet tant qu'un premier code n'a pas prouvé que l'application l'a bien enregistrée. */
  async setup(
    user: AuthUser,
    password: string | undefined,
    ip?: string,
  ): Promise<TwoStepSetup> {
    await this.assertPassword(user, password, ip);
    const secret = newSecret();
    const values = {
      secret: seal(secret, user.sub),
      lastStep: 0,
      recoveryHashes: [],
    };
    const [saved] = await this.db
      .insert(twoStep)
      .values({ userId: user.sub, ...values })
      .onConflictDoUpdate({
        target: twoStep.userId,
        set: values,
        setWhere: isNull(twoStep.enabledAt),
      })
      .returning({ id: twoStep.userId });
    if (!saved)
      throw new ConflictException(
        'La connexion en deux étapes est déjà activée.',
      );
    const key = base32(secret);
    return {
      secret: key,
      uri: `otpauth://totp/Scovia:${encodeURIComponent(user.phone)}?secret=${key}&issuer=Scovia`,
    };
  }

  /** Active la protection et remet les codes de secours, montrés cette seule fois. */
  async confirm(user: AuthUser, code: string, ip?: string) {
    await this.own(() => this.verifier.consume(user.sub, code, ip, true));
    return this.issueCodes(user.sub, { enabledAt: new Date() });
  }

  async renewCodes(user: AuthUser, code: string, ip?: string) {
    await this.own(() => this.verifier.consume(user.sub, code, ip));
    return this.issueCodes(user.sub);
  }

  async disable(user: AuthUser, code: string, ip?: string) {
    await this.own(() => this.verifier.consume(user.sub, code, ip));
    await this.db.delete(twoStep).where(eq(twoStep.userId, user.sub));
    return { ok: true };
  }

  private async issueCodes(userId: string, extra: { enabledAt?: Date } = {}) {
    const recoveryCodes = newRecoveryCodes();
    await this.db
      .update(twoStep)
      .set({
        ...extra,
        recoveryHashes: recoveryCodes.map((code) => recoveryHash(code, userId)),
      })
      .where(eq(twoStep.userId, userId));
    return { recoveryCodes };
  }

  /** Mot de passe redemandé : un poste laissé ouvert ne permet pas de verrouiller le compte de son titulaire. */
  private async assertPassword(
    user: AuthUser,
    password: string | undefined,
    ip?: string,
  ) {
    const [row] = await this.db
      .select({ hash: users.passwordHash })
      .from(users)
      .where(eq(users.id, user.sub));
    if (!row) throw new UnauthorizedException();
    const hash = row.hash;
    if (!hash) return;
    await this.own(() =>
      this.throttle.guarded(
        'password',
        [[`pwd:${user.sub}`, LIMITS.passwordChange]],
        ip,
        async () => {
          if (!verifyPassword(password ?? '', hash))
            throw new UnauthorizedException('Mot de passe incorrect.');
        },
      ),
    );
  }

  /** La personne est déjà connectée : un code faux est une erreur de saisie (400), pas une session à fermer (401). */
  private async own<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof UnauthorizedException)
        throw new BadRequestException(e.message);
      throw e;
    }
  }
}
