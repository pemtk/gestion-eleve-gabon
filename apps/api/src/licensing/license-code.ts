import {
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
  type KeyObject,
} from 'node:crypto';
import {
  LICENSE_PREFIX,
  licensePayloadSchema,
  type LicensePayload,
} from '@sge/shared';

/** Fichier de licence signé (Ed25519) : « SCOVIA1.contenu.signature ». Se contrôle avec la seule clé publique. */

export const readPrivateKey = (base64: string): KeyObject =>
  createPrivateKey({
    key: Buffer.from(base64, 'base64'),
    format: 'der',
    type: 'pkcs8',
  });
export const readPublicKey = (base64: string): KeyObject =>
  createPublicKey({
    key: Buffer.from(base64, 'base64'),
    format: 'der',
    type: 'spki',
  });

export function signLicense(payload: LicensePayload, key: KeyObject): string {
  const content = `${LICENSE_PREFIX}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  return `${content}.${sign(null, Buffer.from(content), key).toString('base64url')}`;
}

/** Contenu de la licence, ou null si elle est illisible, modifiée ou signée par une autre clé. */
export function openLicense(
  code: string,
  key: KeyObject,
): LicensePayload | null {
  const [prefix, content, signature, ...rest] = code.split('.');
  if (prefix !== LICENSE_PREFIX || !content || !signature || rest.length)
    return null;
  const signed = verify(
    null,
    Buffer.from(`${prefix}.${content}`),
    key,
    Buffer.from(signature, 'base64url'),
  );
  if (!signed) return null;
  const parsed = licensePayloadSchema.safeParse(
    JSON.parse(Buffer.from(content, 'base64url').toString('utf8')),
  );
  return parsed.success ? parsed.data : null;
}
