import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { KeyObject } from 'node:crypto';
import { readPublicKey } from './license-code.js';

/** Déposé dans l'image Docker de l'édition locale à sa construction (`LICENSE_PUBLIC_KEY`). */
const PUBLIC_KEY_FILE = join(
  import.meta.dirname,
  '..',
  '..',
  'license-public-key.txt',
);

/**
 * Clé publique de l'éditeur. Sa présence fait l'édition locale, qui a besoin d'une licence ; sans elle (plateforme hébergée),
 * rien n'est limité. En production, elle ne se lit que dans l'image : un réglage du serveur ne peut ni la changer ni l'enlever.
 */
export function licensePublicKey(): KeyObject | null {
  if (existsSync(PUBLIC_KEY_FILE))
    return readPublicKey(readFileSync(PUBLIC_KEY_FILE, 'utf8').trim());
  const key = process.env.LICENSE_PUBLIC_KEY;
  return key && process.env.NODE_ENV !== 'production'
    ? readPublicKey(key)
    : null;
}

/** Version installée, écrite dans l'image à sa construction. */
export const appVersion = (): string | null =>
  process.env.SCOVIA_VERSION || null;
