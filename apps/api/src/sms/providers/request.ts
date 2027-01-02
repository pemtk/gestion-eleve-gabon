import { SmsProviderError } from '../sms-provider.js';

const TIMEOUT_MS = 10_000;

/**
 * Appel HTTP à un opérateur, borné dans le temps. Une erreur réseau devient un `SmsProviderError` sans
 * l'adresse appelée : elle contient les identifiants chez certains opérateurs.
 */
export async function requestProvider(
  url: string,
  init: RequestInit = {},
): Promise<{ status: number; body: string }> {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: response.status, body: await response.text() };
  } catch (e) {
    const timedOut = e instanceof Error && e.name === 'TimeoutError';
    throw new SmsProviderError(
      'service',
      timedOut ? 'délai dépassé' : 'opérateur injoignable',
    );
  }
}

/** Statuts HTTP qui condamnent tous les envois : clé refusée, crédit épuisé, débit dépassé, panne. */
export const isServiceFailure = (status: number) =>
  [401, 402, 403, 404, 429].includes(status) || status >= 500;
