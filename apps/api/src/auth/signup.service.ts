import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lt } from 'drizzle-orm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { initials, type SignupInput } from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import { pendingSignups, users } from '../db/schema.js';
import { AuthThrottleService } from './auth-throttle.service.js';
import { OtpService } from './otp.service.js';
import { hashPassword } from './password.js';
import { UserLookupService } from './user-lookup.service.js';

/** Le temps de recevoir le SMS et d'en redemander un. */
const SIGNUP_TTL_MS = 60 * 60_000;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/** Inscription d'un parent : rien n'est créé tant que le numéro n'est pas validé par le code SMS. */
@Injectable()
export class SignupService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly throttle: AuthThrottleService,
    private readonly users: UserLookupService,
    private readonly otp: OtpService,
  ) {}

  async start(input: SignupInput, ip?: string) {
    if (await this.users.findByPhone(input.phone))
      throw new ConflictException('Un compte existe déjà avec ce numéro.');
    this.otp.assertAvailable(input.phone);
    await this.throttle.smsQuota(input.phone, ip);
    await this.db
      .delete(pendingSignups)
      .where(lt(pendingSignups.expiresAt, new Date()));
    const signupToken = randomBytes(24).toString('base64url');
    await this.db.insert(pendingSignups).values({
      tokenHash: hashToken(signupToken),
      phone: input.phone,
      name: `${input.firstName} ${input.lastName}`,
      passwordHash: hashPassword(input.password),
      expiresAt: new Date(Date.now() + SIGNUP_TTL_MS),
    });
    return { ...(await this.otp.requestOtp(input.phone)), signupToken };
  }

  /** Une inscription est-elle en attente pour ce numéro (renvoi du code SMS) ? */
  async isPending(phone: string): Promise<boolean> {
    const [row] = await this.db
      .select({ phone: pendingSignups.phone })
      .from(pendingSignups)
      .where(
        and(
          eq(pendingSignups.phone, phone),
          gt(pendingSignups.expiresAt, new Date()),
        ),
      )
      .limit(1);
    return !!row;
  }

  /**
   * Après validation du code SMS : crée le compte à partir de l'inscription de CET appareil (jeton).
   * Si l'école a créé un compte pour ce numéro entre-temps, il est gardé tel quel. Les autres inscriptions du numéro sont effacées.
   */
  async complete(phone: string, signupToken?: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [pending] = signupToken
        ? await tx
            .select()
            .from(pendingSignups)
            .where(
              and(
                eq(pendingSignups.tokenHash, hashToken(signupToken)),
                eq(pendingSignups.phone, phone),
                gt(pendingSignups.expiresAt, new Date()),
              ),
            )
        : [];
      if (pending)
        await tx
          .insert(users)
          .values({
            id: `u-${randomUUID()}`,
            phone,
            name: pending.name,
            initials: initials(pending.name),
            role: 'parent',
            title: 'Parent',
            schoolId: null,
            passwordHash: pending.passwordHash,
            activated: true,
          })
          .onConflictDoNothing({ target: users.phone });
      await tx.delete(pendingSignups).where(eq(pendingSignups.phone, phone));
    });
  }
}
