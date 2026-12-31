import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { WEEKDAY_LABELS, type LeaveSettings } from '@sge/shared';
import { Button, Input, Notice, Section } from '~/components/ui';

/** Règles de congé de l'école : types, jours décomptés et vérification préalable. */
export function LeaveSettingsForm({ settings }: { settings: LeaveSettings }) {
  const busy = useNavigation().state !== 'idle';
  const [types, setTypes] = useState(settings.types);
  const [days, setDays] = useState(settings.workingDays);
  const [reviewRequired, setReviewRequired] = useState(settings.reviewRequired);
  const update = (index: number, change: Partial<(typeof types)[number]>) =>
    setTypes((current) => current.map((type, i) => (i === index ? { ...type, ...change } : type)));
  return (
    <Form method="post" className="flex flex-col gap-5">
      <input type="hidden" name="intent" value="settings" />
      <input
        type="hidden"
        name="settings"
        value={JSON.stringify({ types, workingDays: days, reviewRequired })}
      />
      <Notice tone="info">
        Scovia n’applique aucune durée légale par défaut. Faites valider vos règles de congé par un
        professionnel du droit du travail de votre pays.
      </Notice>
      <Section title="Types de congé">
        <ul className="flex flex-col gap-3">
          {types.map((type, index) => (
            <li key={index} className="flex flex-wrap items-center gap-3">
              <Input
                aria-label={`Type de congé ${index + 1}`}
                value={type.name}
                required
                maxLength={60}
                onChange={(e) => update(index, { name: e.target.value })}
                className="!w-full sm:!w-72"
              />
              <label className="flex items-center gap-2 text-[13.5px]">
                <input
                  type="checkbox"
                  checked={type.deducts}
                  onChange={(e) => update(index, { deducts: e.target.checked })}
                  className="h-4 w-4 accent-accent"
                />
                Retiré du solde
              </label>
              <label className="flex items-center gap-2 text-[13.5px]">
                <input
                  type="checkbox"
                  checked={type.unpaid ?? false}
                  onChange={(e) => update(index, { unpaid: e.target.checked })}
                  className="h-4 w-4 accent-accent"
                />
                Non payé
              </label>
              {types.length > 1 && (
                <Button
                  variant="ghost"
                  aria-label={`Supprimer ${type.name || 'ce type'}`}
                  onClick={() => setTypes((current) => current.filter((_, i) => i !== index))}
                >
                  Supprimer
                </Button>
              )}
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          icon="plus"
          className="mt-3.5"
          onClick={() =>
            setTypes((current) => [...current, { name: '', deducts: false, unpaid: false }])
          }
        >
          Ajouter un type
        </Button>
      </Section>
      <Section title="Décompte et validation">
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-2 text-[12.5px] text-neutral-700">Jours décomptés</legend>
          {Object.entries(WEEKDAY_LABELS).map(([key, label]) => {
            const day = Number(key);
            return (
              <label key={key} className="flex items-center gap-2 text-[14px]">
                <input
                  type="checkbox"
                  checked={days.includes(day)}
                  onChange={() =>
                    setDays((current) =>
                      current.includes(day) ? current.filter((d) => d !== day) : [...current, day],
                    )
                  }
                  className="h-4 w-4 accent-accent"
                />
                {label}
              </label>
            );
          })}
        </fieldset>
        <label className="mt-4 flex items-start gap-2.5 text-[14px]">
          <input
            type="checkbox"
            checked={reviewRequired}
            onChange={(e) => setReviewRequired(e.target.checked)}
            className="mt-1 h-4 w-4 flex-none accent-accent"
          />
          Un responsable doit vérifier chaque demande avant son approbation
        </label>
      </Section>
      <Button type="submit" icon="check" disabled={busy} className="self-start">
        Enregistrer les règles
      </Button>
    </Form>
  );
}
