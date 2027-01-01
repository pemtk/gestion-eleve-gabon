import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { manualCodes } from '../activation/manual-codes.js';
import { DB, type Db } from '../db/db.module.js';
import { otpCodes } from '../db/schema.js';
import { SmsGateway } from '../sms/sms.gateway.js';
import { isProd } from './auth.shared.js';

const OTP_TTL_MS = 5 * 60_000;

/** Un code remis en main propre attend que la personne revienne devant un ordinateur. */
const MANUAL_TTL_MS = 48 * 3_600_000;

const MAX_ATTEMPTS = 5;

/** Réponse d'une demande de code, identique que le numéro ait un compte ou non. */
export const otpAnswer = () =>
  manualCodes()
    ? { sent: false, manual: true as const, resendInSeconds: 60 }
    : { sent: true, resendInSeconds: 60 };

const randomCode = () => String(randomInt(100000, 1000000));

/** Code de vérification à 6 chiffres envoyé par SMS : émission, expiration et nombre d'essais. */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly sms: SmsGateway,
  ) {}

  /** À appeler avant tout : refuse si aucun SMS ne peut partir, que le numéro ait un compte ou non. */
  assertAvailable(phone: string) {
    if (!manualCodes()) this.sms.assertAvailable(phone);
  }

  /**
   * Émet un code et attend que l'opérateur ait accepté le SMS : en cas d'échec, l'utilisateur est prévenu.
   * Sans SMS, demander un code n'en crée pas : la direction le remet, et celui déjà remis reste valable.
   */
  async requestOtp(phone: string) {
    if (!manualCodes()) await this.deliver(phone, await this.issue(phone));
    return otpAnswer();
  }

  /**
   * Émet un code sans attendre l'opérateur : la durée de la réponse ne révèle pas si le numéro a un compte.
   * Une panne est signalée à la demande suivante, par `assertAvailable`.
   */
  async requestOtpDiscreetly(phone: string) {
    if (manualCodes()) return;
    const code = await this.issue(phone);
    this.deliver(phone, code).catch(() =>
      this.logger.warn('Code non envoyé (voir le journal SMS).'),
    );
  }

  private async deliver(phone: string, code: string) {
    await this.sms.send(
      phone,
      `Scovia : votre code est ${code}. Valable 5 minutes. Ne le donnez à personne.`,
    );
  }

  /** Hors production le code est fixe (123456) pour faciliter les démonstrations. */
  private async issue(phone: string): Promise<string> {
    const code = isProd() ? randomCode() : '123456';
    await this.store(phone, code, OTP_TTL_MS);
    return code;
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
