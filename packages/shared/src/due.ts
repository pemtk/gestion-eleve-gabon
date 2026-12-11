/* Échéances de tâches : `tasks.due` stocke un timestamp ; le client envoie un jour ISO
 * (« 2025-11-14 ») calculé au clic (une création en file hors-ligne doit dater du choix
 * du prof, pas de la synchronisation). `dueLabel` régénère le libellé français à la
 * lecture ; `dueToDate` convertit les choix du sélecteur (« Demain », « Vendredi »). */

const WEEKDAYS: Record<string, number> = {
  dimanche: 0,
  lundi: 1,
  mardi: 2,
  mercredi: 3,
  jeudi: 4,
  vendredi: 5,
  samedi: 6,
};

const MONTHS: Record<string, number> = {
  janv: 0,
  janvier: 0,
  févr: 1,
  février: 1,
  fevr: 1,
  fevrier: 1,
  mars: 2,
  avr: 3,
  avril: 3,
  mai: 4,
  juin: 5,
  juil: 6,
  juillet: 6,
  août: 7,
  aout: 7,
  sept: 8,
  septembre: 8,
  oct: 9,
  octobre: 9,
  nov: 10,
  novembre: 10,
  déc: 11,
  décembre: 11,
  dec: 11,
  decembre: 11,
};

const DAY_MS = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const WEEKDAY_LABELS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTH_LABELS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

/** Libellé français d'une échéance : « Aujourd’hui », « Demain », « Vendredi » (≤ 6 j) ou « 12 nov. ». */
export function dueLabel(due: Date, now = new Date()): string {
  const diff = Math.round((startOfDay(due).getTime() - startOfDay(now).getTime()) / DAY_MS);
  if (diff === 0) return 'Aujourd’hui';
  if (diff === 1) return 'Demain';
  if (diff === -1) return 'Hier';
  if (diff > 1 && diff <= 6) return WEEKDAY_LABELS[due.getDay()]!;
  return `${due.getDate()} ${MONTH_LABELS[due.getMonth()]}`;
}

/** Jour ISO local (« 2025-11-14 ») — `toISOString` décalerait d'un jour en UTC positif. */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Inverse : « 2025-11-14 » → midi heure locale (au centre du jour, immunisé contre les fuseaux). */
export function dayFromIso(day: string): Date {
  return new Date(`${day}T12:00:00`);
}

/** Date approximative de l'échéance ; « Aujourd'hui »/« Demain » comptent pour le jour même. */
export function dueToDate(label: string, now = new Date()): Date | null {
  const t = label.toLowerCase().trim();
  const today = startOfDay(now);
  if (t.startsWith('aujourd')) return today;
  if (t.startsWith('demain')) return new Date(today.getTime() + DAY_MS);
  if (t.startsWith('hier')) return new Date(today.getTime() - DAY_MS);
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  // « 12 nov. » ou « vendredi 13 nov » : jour + mois, année = la prochaine occurrence.
  const dayMonth = /(\d{1,2})\s*([a-zéû.]{3,})/.exec(t);
  if (dayMonth) {
    const mo = MONTHS[dayMonth[2].replace(/\.$/, '')];
    if (mo !== undefined) {
      const day = Number(dayMonth[1]);
      let d = new Date(now.getFullYear(), mo, day);
      if (d.getTime() < today.getTime() - DAY_MS) d = new Date(now.getFullYear() + 1, mo, day);
      return d;
    }
  }
  // Jour de la semaine seul (« Vendredi », « Lundi ») : prochaine occurrence, jamais aujourd'hui.
  for (const [name, wd] of Object.entries(WEEKDAYS)) {
    if (new RegExp(`\\b${name}\\b`).test(t)) {
      const delta = (wd - today.getDay() + 7) % 7 || 7;
      return new Date(today.getTime() + delta * DAY_MS);
    }
  }
  return null;
}
