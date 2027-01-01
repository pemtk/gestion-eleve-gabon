import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const STEP_SECONDS = 30;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Clé partagée avec l'application d'authentification (160 bits, taille conseillée par la RFC 4226). */
export const newSecret = () => randomBytes(20);

/** Écriture en base 32 (RFC 4648, sans remplissage), attendue par les applications. */
export function base32(bytes: Buffer): string {
  const bits = [...bytes].map((b) => b.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{1,5}/g) ?? [])
    .map((chunk) => BASE32[parseInt(chunk.padEnd(5, '0'), 2)])
    .join('');
}

/** Code à 6 chiffres d'un intervalle de 30 secondes (RFC 6238, SHA-1). */
export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', secret).update(counter).digest();
  const offset = digest.at(-1)! & 0xf;
  const value = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, '0');
}

export const stepOf = (now: number) => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * Intervalle auquel correspond ce code, à un intervalle près (horloge du téléphone décalée) ; null s'il est faux
 * ou si cet intervalle a déjà servi (`lastStep`) : un code vu par-dessus l'épaule ne se rejoue pas.
 */
export function matchingStep(
  secret: Buffer,
  code: string,
  lastStep: number,
  now = Date.now(),
): number | null {
  const current = stepOf(now);
  const given = Buffer.from(code);
  for (const step of [current, current - 1, current + 1]) {
    const expected = Buffer.from(codeAt(secret, step));
    if (
      step > lastStep &&
      given.length === expected.length &&
      timingSafeEqual(given, expected)
    )
      return step;
  }
  return null;
}
