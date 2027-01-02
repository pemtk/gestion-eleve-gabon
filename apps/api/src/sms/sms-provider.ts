/** Message prêt à partir : numéro international (« +23670123456 ») et texte limité à l'alphabet GSM. */
export interface SmsMessage {
  to: string;
  text: string;
}

/** Contrat commun des opérateurs : `send` se termine quand l'opérateur a accepté le message, et échoue sinon. */
export interface SmsProvider {
  readonly name: string;
  send(message: SmsMessage): Promise<void>;
}

/**
 * Refus ou panne d'un opérateur. `scope` dit si seul ce message est en cause (numéro refusé) ou si
 * plus aucun ne partira (clé invalide, crédit épuisé, opérateur injoignable).
 * `reason` va dans les journaux : jamais de clé, de numéro ni de texte du message.
 */
export class SmsProviderError extends Error {
  constructor(
    readonly scope: 'message' | 'service',
    readonly reason: string,
  ) {
    super(reason);
  }
}
