import { z } from 'zod';

/** Jours fériés et fermetures : saisis par chaque école, aucun calendrier officiel n'est supposé. */
const holidaySchema = z.object({
  date: z.iso.date('Date de jour férié invalide.'),
  name: z.string().trim().min(1, 'Nommez chaque jour férié.').max(80),
  /** Revient chaque année à la même date, à partir de celle indiquée. */
  yearly: z.boolean().default(false),
});
export type Holiday = z.infer<typeof holidaySchema>;

export const holidaysSchema = z.object({
  holidays: z
    .array(holidaySchema)
    .max(200, '200 jours fériés au maximum.')
    .refine(
      (holidays) => new Set(holidays.map((holiday) => holiday.date)).size === holidays.length,
      'Deux jours fériés portent la même date.',
    )
    .transform((holidays) => [...holidays].sort((a, b) => a.date.localeCompare(b.date))),
});
export type HolidaysInput = z.infer<typeof holidaysSchema>;

/** Jour férié à une date donnée, ou null. */
export function holidayOn(date: string, holidays: Holiday[]): Holiday | null {
  return (
    holidays.find(
      (holiday) =>
        holiday.date === date ||
        (holiday.yearly && holiday.date < date && holiday.date.slice(5) === date.slice(5)),
    ) ?? null
  );
}
