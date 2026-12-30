import { createHmac, timingSafeEqual } from 'node:crypto';
import { requiredSecret } from '../common/secrets.js';

/** Clé de signature des liens de fichiers : dédiée si elle est définie, sinon celle des jetons de session. */
export const signingSecret = () =>
  requiredSecret('FILES_SIGNING_SECRET', 'JWT_SECRET');

export const signatureOf = (
  fileId: string,
  expires: number,
  secret = signingSecret(),
): string =>
  createHmac('sha256', secret)
    .update(`${fileId}.${expires}`)
    .digest('base64url');

/** Lien valable jusqu'à `expires` (secondes Unix) pour CE fichier uniquement : ni l'identifiant ni la date ne peuvent être changés. */
export function verifySignature(
  fileId: string,
  expires: number,
  signature: string,
  now = Date.now(),
  secret = signingSecret(),
): boolean {
  if (!Number.isFinite(expires) || expires * 1000 < now) return false;
  const expected = Buffer.from(signatureOf(fileId, expires, secret));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
