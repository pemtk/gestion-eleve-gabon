const MIN_LENGTH = 32;

/**
 * Clé secrète lue dans l'environnement. En production, une clé absente, trop courte ou restée à une valeur d'exemple
 * empêche le démarrage : avec une clé connue, n'importe qui fabriquerait une session valide.
 */
export function requiredSecret(...names: string[]): string {
  const name = names.find((n) => process.env[n]);
  const secret = name ? process.env[name]! : '';
  if (process.env.NODE_ENV !== 'production')
    return secret || 'dev-only-secret-change-me';
  if (!secret)
    throw new Error(`${names.join(' ou ')} est obligatoire en production.`);
  if (secret.length < MIN_LENGTH || /change-me/i.test(secret))
    throw new Error(
      `${name} n'est pas sûr : ${MIN_LENGTH} caractères aléatoires au moins (openssl rand -hex 32).`,
    );
  return secret;
}
