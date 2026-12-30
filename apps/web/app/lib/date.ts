import { longDate, todayIso } from '@sge/shared';

/** « 2027-06-28 » → « 28 juin 2027 » ; un tiret si la date n'est pas renseignée. */
export const dateLabel = (iso: string | null | undefined) =>
  iso ? longDate(new Date(`${iso}T00:00:00`)) : '—';

/** Jour d'un horodatage, à l'heure des pays couverts : le même au serveur et dans le navigateur. */
export const dayLabel = (timestamp: string) => dateLabel(todayIso(new Date(timestamp)));
