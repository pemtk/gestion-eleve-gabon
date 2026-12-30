const DAY_MS = 86_400_000;
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Libellé relatif lisible : « Aujourd’hui, 10:05 », « Hier » ou « 12 nov. ». */
export const whenLabel = (d: Date, now = new Date()) => {
  if (sameDay(d, now))
    return `Aujourd’hui, ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  if (sameDay(d, new Date(now.getTime() - DAY_MS))) return 'Hier';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};
