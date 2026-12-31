import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import type { Holiday } from '@sge/shared';
import { Button, Input, Section } from '~/components/ui';

/** Jours fériés et fermetures de l'école : ils ne sont pas décomptés des congés. */
export function HolidaysForm({ holidays }: { holidays: Holiday[] }) {
  const busy = useNavigation().state !== 'idle';
  const [rows, setRows] = useState(holidays);
  const update = (index: number, change: Partial<Holiday>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...change } : row)));
  return (
    <Section title="Jours fériés et fermetures">
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intent" value="holidays" />
        <input type="hidden" name="holidays" value={JSON.stringify(rows)} />
        <p className="text-[13.5px] text-neutral-700">
          Ces jours ne sont pas décomptés des congés, et les cours prévus chaque semaine n’y sont
          pas attendus. Saisissez le calendrier de votre pays ; les fêtes dont la date change
          s’ajoutent chaque année.
        </p>
        {!rows.length && (
          <p className="text-[14px] text-neutral-600 italic">Aucun jour férié enregistré.</p>
        )}
        <ul className="flex flex-col gap-3">
          {rows.map((row, index) => (
            <li key={index} className="flex flex-wrap items-center gap-3">
              <Input
                type="date"
                aria-label={`Date du jour férié ${index + 1}`}
                value={row.date}
                required
                onChange={(event) => update(index, { date: event.target.value })}
                className="!w-44"
              />
              <Input
                aria-label={`Nom du jour férié ${index + 1}`}
                placeholder="Nom"
                value={row.name}
                required
                maxLength={80}
                onChange={(event) => update(index, { name: event.target.value })}
                className="!w-full sm:!w-72"
              />
              <label className="flex items-center gap-2 text-[13.5px]">
                <input
                  type="checkbox"
                  checked={row.yearly}
                  onChange={(event) => update(index, { yearly: event.target.checked })}
                  className="h-4 w-4 accent-accent"
                />
                Chaque année
              </label>
              <Button
                variant="ghost"
                aria-label={`Supprimer ${row.name || 'ce jour férié'}`}
                onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
              >
                Supprimer
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon="plus"
            onClick={() =>
              setRows((current) => [...current, { date: '', name: '', yearly: false }])
            }
          >
            Ajouter un jour
          </Button>
          <Button type="submit" icon="check" disabled={busy}>
            Enregistrer les jours fériés
          </Button>
        </div>
        <p className="text-[12.5px] text-neutral-600">
          Les congés en cours et à venir sont recalculés, les congés terminés ne changent pas.
        </p>
      </Form>
    </Section>
  );
}
