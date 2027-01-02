import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DEMO_USERS, type LoginInput, type Role } from '@sge/shared';
import { LIMITS, type Limit } from '../common/rate-limiter.js';
import { DB, type Db } from '../db/db.module.js';
import { users } from '../db/schema.js';
import { hashPassword, verifyPassword } from './password.js';
import { AuthThrottleService } from './auth-throttle.service.js';
import { UserLookupService } from './user-lookup.service.js';
import { markRecordsActivated } from './account-activation.js';
import { otpAnswer, OtpService } from './otp.service.js';
import { SignupService } from './signup.service.js';
import { TwoStepLoginService } from './two-step/two-step-login.service.js';
import { toSessionUser, isProd } from './auth.shared.js';

/** Haché factice : vérifié quand le numéro n'a pas de compte, pour que le temps de réponse ne révèle pas son existence. */
const DUMMY_HASH = hashPassword('motdepasse-factice-1');

/** Connexion par mot de passe ou par code SMS, activation d'un compte et accès de démonstration. */
@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly throttle: AuthThrottleService,
    private readonly users: UserLookupService,
    private readonly otp: OtpService,
    private readonly twoStep: TwoStepLoginService,
    private readonly signups: SignupService,
  ) {}

  /** Demande de code depuis l'écran « Activer mon compte » : un SMS n'est envoyé que si le numéro a un compte ou une inscription en cours (réponse identique sinon). */
  async requestOtpIfAccount(phone: string, ip?: string) {
    this.otp.assertAvailable(phone);
    await this.throttle.smsQuota(phone, ip);
    if (
      (await this.users.findByPhone(phone)) ||
      (await this.signups.isPending(phone))
    )
      await this.otp.requestOtpDiscreetly(phone);
    return otpAnswer();
  }

  async login(input: LoginInput, ip?: string) {
    if (input.mode === 'otp') {
      this.otp.assertAvailable(input.phone);
      await this.throttle.smsQuota(input.phone, ip);
      if (!(await this.users.findByPhone(input.phone)))
        throw new UnauthorizedException('Aucun compte actif avec ce numéro.');
      return {
        otpRequired: true as const,
        ...(await this.otp.requestOtp(input.phone)),
      };
    }
    const keys: [string, Limit][] = [
      [`login:phone:${input.phone}`, LIMITS.loginPhone],
      ...(ip ? [[`login:ip:${ip}`, LIMITS.loginIp] as [string, Limit]] : []),
    ];
    const record = await this.throttle.guarded('login', keys, ip, async () => {
      const r = await this.users.findByPhone(input.phone);
      // Même réponse et même travail (vérification du mot de passe) que le compte existe ou non.
      const matches = verifyPassword(
        input.password,
        r?.passwordHash ?? DUMMY_HASH,
      );
      if (!r || !r.activated || !r.passwordHash || !matches)
        throw new UnauthorizedException('Numéro ou mot de passe incorrect.');
      return r;
    });
    return this.twoStep.open(toSessionUser(record));
  }

  async verifyOtp(
    phone: string,
    code: string,
    ip?: string,
    signupToken?: string,
  ) {
    const keys: [string, Limit][] = [
      [`otp:phone:${phone}`, LIMITS.otpVerifyPhone],
      ...(ip ? [[`otp:ip:${ip}`, LIMITS.otpVerifyIp] as [string, Limit]] : []),
    ];
    await this.throttle.guarded('otp', keys, ip, () =>
      this.otp.consumeOtp(phone, code),
    );
    await this.signups.complete(phone, signupToken);
    const [record] = await this.db
      .update(users)
      .set({ activated: true })
      .where(and(eq(users.phone, phone), isNull(users.disabledAt)))
      .returning();
    if (!record)
      throw new UnauthorizedException('Aucun compte actif avec ce numéro.');
    await markRecordsActivated(this.db, record.id);
    return this.twoStep.open(toSessionUser(record));
  }

  /** Connexion de démonstration (désactivée en production). */
  async demo(role: Role) {
    if (isProd()) throw new UnauthorizedException();
    return this.twoStep.open(await this.users.me(DEMO_USERS[role].phone));
  }
}
