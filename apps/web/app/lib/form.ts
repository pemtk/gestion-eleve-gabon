/** Lit un champ texte d'un FormData. */
export const str = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim();
/** Lit une case à cocher / un interrupteur. */
export const flag = (fd: FormData, key: string) => fd.get(key) === 'on' || fd.get(key) === 'true';
/** Jour lu dans l'adresse, jamais à venir ; `today` s'il est absent ou mal formé. */
export const dayParam = (value: string | null, today: string) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && value <= today
    ? value
    : today;
/** Mois (AAAA-MM) lu dans l'adresse ; celui de `today` s'il est absent ou mal formé. */
export const monthParam = (value: string | null, today: string) =>
  value && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) ? value : today.slice(0, 7);
