import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import type { SessionUser, TwoStepChallenge } from '@sge/shared';
import { AuditService } from '../../audit/audit.service.js';
import { DB, type Db } from '../../db/db.module.js';
import { users } from '../../db/schema.js';
import { AuthSessionService } from '../auth-session.service.js';
import { toSessionUser } from '../auth.shared.js';
import { challengeKey } from './two-step-crypto.js';
import { TwoStepVerifierService } from './two-step-verifier.service.js';

const CHALLENGE_SECONDS = 5 * 60;

/** Ouverture de session : si le compte est protégé, la première étape ne donne qu'une preuve, à échanger contre la session avec le second code. */
@Injectable()
export class TwoStepLoginService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly jwt: JwtService,
    private readonly sessions: AuthSessionService,
    private readonly verifier: TwoStepVerifierService,
    private readonly audit: AuditService,
  ) {}

  async open(user: SessionUser) {
    if (!(await this.verifier.isEnabled(user.id)))
      return this.sessions.session(user);
    const challenge = await this.jwt.signAsync(
      { sub: user.id },
      { secret: challengeKey(), expiresIn: CHALLENGE_SECONDS },
    );
    return { twoStepRequired: true, challenge } satisfies TwoStepChallenge;
  }

  async complete(challenge: string, code: string, ip?: string) {
    const userId = await this.ownerOf(challenge);
    const { recovery } = await this.verifier.consume(userId, code, ip);
    const [record] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    if (!record?.activated || record.disabledAt) throw this.expired();
    if (recovery)
      await this.audit.record({
        action: 'auth.two_step.recovery',
        resourceType: 'user',
        resourceId: record.id,
        userId: record.id,
        schoolId: record.schoolId,
        ip,
      });
    return this.sessions.session(toSessionUser(record));
  }

  private async ownerOf(challenge: string) {
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(challenge, {
        secret: challengeKey(),
      });
      return sub;
    } catch {
      throw this.expired();
    }
  }

  private expired() {
    return new UnauthorizedException({
      statusCode: 401,
      code: 'two_step_expired',
      message: 'Délai dépassé : recommencez la connexion.',
    });
  }
}
