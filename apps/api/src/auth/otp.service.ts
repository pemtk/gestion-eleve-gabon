import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { manualCodes } from '../activation/manual-codes.js';
import { DB, type Db } from '../db/db.module.js';
import { otpCodes } from '../db/schema.js';
import { SmsGateway } from './sms.gateway.js';
import { isProd } from './auth.shared.js';

const OTP_TTL_MS = 5 * 60_000;

/** Un code remis en main propre attend que la personne revienne devant un ordinateur. */
const MANUAL_TTL_MS = 48 * 3_600_000;

const MAX_ATTEMPTS = 5;

const randomCode = () => String(randomInt(100000, 1000000));

/** Code de vérification à 6 chiffres envoyé par SMS : émission, expiration et nombre d'essais. */
@Injectable()
export class OtpService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly sms: SmsGateway,
  ) {}

  /** Hors production le code est fixe (123456) pour faciliter les démonstrations. */
  async requestOtp(phone: string) {
    // Sans SMS, demander un code n'en crée pas : la direction le remet, et celui déjà remis reste valable.
    if (manualCodes())
      return { sent: false, manual: true as const, resendInSeconds: 60 };
    const code = isProd() ? randomCode() : '123456';
    await this.store(phone, code, OTP_TTL_MS);
    this.sms.send(phone, `Votre code de vérification : ${code}`);
    return { sent: true, resendInSeconds: 60 };
  }

  /** Code remis en main propre ; il remplace le précédent. */
  async createManual(phone: string) {
    const code = randomCode();
    const expiresAt = await this.store(phone, code, MANUAL_TTL_MS);
    return { code, expiresAt: expiresAt.toISOString() };
  }

  private async store(phone: string, code: string, ttl: number) {
    const expiresAt = new Date(Date.now() + ttl);
    await this.db
      .insert(otpCodes)
      .values({ phone, code, expiresAt, attempts: 0 })
      .onConflictDoUpdate({
        target: otpCodes.phone,
        set: { code, expiresAt, attempts: 0 },
      });
    return expiresAt;
  }

  async consumeOtp(phone: string, code: string) {
    const [otp] = await this.db
      .select()
      .from(otpCodes)
      .where(eq(otpCodes.phone, phone));
    if (!otp || otp.expiresAt.getTime() < Date.now())
      throw new UnauthorizedException({
        code: 'otp_expired',
        message: 'Code expiré. Demandez-en un nouveau.',
      });
    if (otp.attempts >= MAX_ATTEMPTS)
      throw new UnauthorizedException({
        code: 'otp_locked',
        message: 'Trop d’essais. Demandez un nouveau code.',
      });
    if (otp.code !== code) {
      await this.db
        .update(otpCodes)
        .set({ attempts: otp.attempts + 1 })
        .where(eq(otpCodes.phone, phone));
      throw new UnauthorizedException({
        code: 'otp_wrong',
        message: 'Code incorrect.',
        attemptsLeft: MAX_ATTEMPTS - otp.attempts - 1,
      });
    }
    await this.db.delete(otpCodes).where(eq(otpCodes.phone, phone));
  }
}
