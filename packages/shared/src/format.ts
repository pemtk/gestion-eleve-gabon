/** Formats français : virgule décimale, espace insécable pour les milliers. */
export const nf = new Intl.NumberFormat('fr-FR');
export const formatInt = (n: number) => nf.format(n);

export function formatGrade(value: number): string {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

export function average(values: number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function formatTimer(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Date complète en français : « 28 juin 2027 ». */
export function longDate(date: Date): string {
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Code d'invitation parent à 8 chiffres, affiché « 4829 1726 ». */
export function formatCode(code: string): string {
  return code.replace(/\D/g, '').replace(/(\d{4})(\d{4})/, '$1 $2');
}

/** « 1 élève », « 3 élèves » ; le pluriel irrégulier se précise. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/** Date du jour des pays couverts (tous à UTC+1), au format ISO. */
export function todayIso(now = new Date()): string {
  return new Date(now.getTime() + 3_600_000).toISOString().slice(0, 10);
}
