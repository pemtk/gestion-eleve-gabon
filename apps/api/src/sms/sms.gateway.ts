import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { countryOfPhone } from '@sge/shared';
import { IncidentsService } from '../incidents/incidents.service.js';
import { smsProviderFromEnv } from './sms-config.js';
import { SmsProviderError } from './sms-provider.js';
import { toSmsText } from './sms-text.js';

/** Après une panne de l'opérateur, durée pendant laquelle les demandes sont refusées d'emblée. */
const OUTAGE_MS = 60_000;

const unavailable = () =>
  new ServiceUnavailableException({
    code: 'SMS_UNAVAILABLE',
    message:
      'Les SMS ne partent pas pour le moment. Réessayez dans quelques minutes.',
  });

/** « +23670123456 » → « +236…56 » : assez pour un diagnostic, sans numéro complet dans les journaux. */
const masked = (phone: string) => `${phone.slice(0, 4)}…${phone.slice(-2)}`;

/**
 * Envoi des SMS (codes, invitations) par l'opérateur choisi dans l'environnement.
 * Sans opérateur : le message est écrit dans le journal en développement, et refusé en production,
 * où l'utilisateur doit savoir qu'aucun SMS ne viendra.
 */
@Injectable()
export class SmsGateway {
  private readonly logger = new Logger('SMS');
  private readonly provider = smsProviderFromEnv();
  private outageUntil = 0;
  /** Panne en cours : vrai au démarrage, pour clore un incident ouvert avant un redémarrage. */
  private failing = true;

  constructor(@Optional() private readonly incidents?: IncidentsService) {
    if (this.provider) this.logger.log(`Opérateur : ${this.provider.name}`);
    else if (process.env.NODE_ENV === 'production')
      this.logger.warn(
        'SMS_PROVIDER absent : aucun SMS ne partira (codes et invitations).',
      );
  }

  /**
   * Refuse la demande si aucun SMS ne peut partir vers ce numéro. Ne dépend pas de l'existence d'un compte.
   * Limiter les envois aux pays couverts protège le budget des numéros surtaxés à l'étranger.
   */
  assertAvailable(phone: string): void {
    if (!countryOfPhone(phone))
      throw new BadRequestException(
        'Les SMS ne sont envoyés que vers les pays couverts par Scovia.',
      );
    const missing = !this.provider && process.env.NODE_ENV === 'production';
    if (missing || this.outageUntil > Date.now()) throw unavailable();
  }

  /** Se termine quand l'opérateur a accepté le message ; échoue (503) sinon. */
  async send(phone: string, message: string): Promise<void> {
    this.assertAvailable(phone);
    const text = toSmsText(message);
    if (!this.provider) {
      this.logger.log(`(simulé) ${phone} : ${text}`);
      return;
    }
    try {
      await this.provider.send({ to: phone, text });
      if (this.failing) {
        this.failing = false;
        await this.incidents?.resolve('sms');
      }
    } catch (e) {
      const known = e instanceof SmsProviderError;
      if (!known || e.scope === 'service') {
        this.outageUntil = Date.now() + OUTAGE_MS;
        this.failing = true;
        await this.incidents?.report('sms');
      }
      this.logger.error(
        `Échec ${this.provider.name} vers ${masked(phone)} : ${known ? e.reason : 'erreur interne'}`,
      );
      throw unavailable();
    }
  }
}
