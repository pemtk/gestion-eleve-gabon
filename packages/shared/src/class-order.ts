/* Ordre pédagogique des classes : de la maternelle à la terminale, et non l'ordre alphabétique. */

/** Niveaux du plus petit au plus grand ; « 1er / 1ère » de lycée vient après la seconde. */
const LEVELS: RegExp[] = [
  /^(tps|toute petite)/,
  /^(ps|petite)/,
  /^(ms|moyenne)/,
  /^(gs|grande|maternelle)/,
  /^ci\b/,
  /^cp\s?1/,
  /^cp/,
  /^ce\s?1/,
  /^ce\s?2/,
  /^cm\s?1/,
  /^cm\s?2/,
  /^(6|sixieme)/,
  /^(5|cinquieme)/,
  /^(4|quatrieme)/,
  /^(3|troisieme)/,
  /^(2|seconde)/,
  /^(1|premiere)/,
  /^(t|terminale)/,
];

const plain = (name: string) => name.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Rang du niveau ; un nom inconnu se range à la fin. */
function levelRank(name: string): number {
  const rank = LEVELS.findIndex((level) => level.test(plain(name)));
  return rank < 0 ? LEVELS.length : rank;
}

/** Compare deux noms de classe : niveau d'abord, puis nom (« 6ème A » avant « 6ème B », « 2 » avant « 10 »). */
export const compareClassNames = (a: string, b: string) =>
  levelRank(a) - levelRank(b) || a.localeCompare(b, 'fr', { numeric: true });
