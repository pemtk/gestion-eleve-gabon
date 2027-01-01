import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

/**
 * `npm run license:keys -w @sge/api -- chemin/scovia-cle-privee.txt`
 * Crée une fois pour toutes la paire de clés de l'éditeur. La clé privée n'est écrite que dans ce fichier (jamais affichée) ;
 * un fichier existant n'est pas remplacé, car les licences déjà vendues dépendent de lui.
 */
const target = process.argv[2];
if (!target) {
  console.error(
    'Usage : npm run license:keys -w @sge/api -- /chemin/scovia-cle-privee.txt',
  );
  process.exit(1);
}
const { privateKey, publicKey } = generateKeyPairSync('ed25519', {
  privateKeyEncoding: { format: 'der', type: 'pkcs8' },
  publicKeyEncoding: { format: 'der', type: 'spki' },
});
try {
  writeFileSync(target, `${privateKey.toString('base64')}\n`, {
    flag: 'wx',
    mode: 0o600,
  });
  console.log(`Clé privée écrite dans ${target} : gardez-en une copie sûre.`);
  console.log(`LICENSE_PUBLIC_KEY=${publicKey.toString('base64')}`);
} catch (e) {
  console.error(`Échec : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
