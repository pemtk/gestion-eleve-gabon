import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
} from 'node:crypto';
import {
  RECOVERY_ALPHABET,
  RECOVERY_CODE_COUNT,
  RECOVERY_CODE_LENGTH,
} from '@sge/shared';
import { requiredSecret } from '../../common/secrets.js';

/** Clé propre à chaque usage, dérivée du secret du serveur : une copie de la base seule ne livre aucun code. */
const keyFor = (usage: string) =>
  Buffer.from(
    hkdfSync(
      'sha256',
      requiredSecret('TWO_STEP_SECRET', 'JWT_SECRET'),
      '',
      `two-step:${usage}`,
      32,
    ),
  );

/** Chiffre la clé de l'application (AES-256-GCM), liée au compte : elle ne peut pas être recopiée sur un autre. */
export function seal(secret: Buffer, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor('secret'), iv);
  cipher.setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(secret), cipher.final()]);
  return [iv, cipher.getAuthTag(), body]
    .map((part) => part.toString('base64url'))
    .join('.');
}

/** Clé déchiffrée ; null si le secret du serveur a changé depuis (les codes de secours et le déblocage restent possibles). */
export function unseal(sealed: string, userId: string): Buffer | null {
  try {
    const [iv, tag, body] = sealed
      .split('.')
      .map((part) => Buffer.from(part, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', keyFor('secret'), iv!, {
      authTagLength: 16,
    });
    decipher.setAAD(Buffer.from(userId));
    decipher.setAuthTag(tag!);
    return Buffer.concat([decipher.update(body!), decipher.final()]);
  } catch {
    return null;
  }
}

/** Empreinte d'un code de secours : le code lui-même n'est jamais enregistré. */
export const recoveryHash = (code: string, userId: string) =>
  createHmac('sha256', keyFor('recovery'))
    .update(`${userId}:${code}`)
    .digest('hex');

export const newRecoveryCodes = () =>
  Array.from({ length: RECOVERY_CODE_COUNT }, () =>
    Array.from(
      { length: RECOVERY_CODE_LENGTH },
      () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)],
    ).join(''),
  );

/** Clé de signature de la preuve de première étape : jamais celle des jetons d'accès, qu'elle ne peut donc pas remplacer. */
export const challengeKey = () => keyFor('challenge').toString('hex');
