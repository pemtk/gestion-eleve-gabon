import { BrevoProvider } from './providers/brevo.provider.js';
import { BudgetSmsProvider } from './providers/budgetsms.provider.js';
import { D7Provider } from './providers/d7.provider.js';
import type { SmsProvider } from './sms-provider.js';

type Env = Record<string, string | undefined>;

const required = (env: Env, name: string) => {
  const value = env[name]?.trim();
  if (!value)
    throw new Error(
      `${name} est obligatoire avec SMS_PROVIDER=${env.SMS_PROVIDER}.`,
    );
  return value;
};

/** Nom affiché comme expéditeur : 11 lettres ou chiffres au plus, règle commune aux opérateurs. */
const senderName = (env: Env) => {
  const sender = env.SMS_SENDER?.trim() || 'Scovia';
  if (!/^[A-Za-z0-9 ]{1,11}$/.test(sender))
    throw new Error(
      'SMS_SENDER : 11 lettres ou chiffres au maximum, sans accent.',
    );
  return sender;
};

/**
 * Opérateur choisi par l'environnement (`SMS_PROVIDER`), ou `null` si aucun ne l'est.
 * Un nom inconnu ou une clé manquante empêche le démarrage : mieux qu'une panne à la première inscription.
 */
export function smsProviderFromEnv(env: Env = process.env): SmsProvider | null {
  switch (env.SMS_PROVIDER?.trim().toLowerCase() ?? '') {
    case '':
      return null;
    case 'brevo':
      return new BrevoProvider(required(env, 'BREVO_API_KEY'), senderName(env));
    case 'd7':
      return new D7Provider(required(env, 'D7_API_TOKEN'), senderName(env));
    case 'budgetsms':
      return new BudgetSmsProvider(
        {
          username: required(env, 'BUDGETSMS_USERNAME'),
          userId: required(env, 'BUDGETSMS_USERID'),
          handle: required(env, 'BUDGETSMS_HANDLE'),
        },
        senderName(env),
      );
    default:
      throw new Error(
        `SMS_PROVIDER inconnu : « ${env.SMS_PROVIDER} » (brevo, d7 ou budgetsms).`,
      );
  }
}
