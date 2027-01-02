import { Form, useSearchParams } from 'react-router';
import { MAX_COEFFICIENT, type SubjectCoefficients } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { Button, Input, Section, Select } from '~/components/ui';
import type { ClassRow } from '~/lib/types';

/** Onglet « Coefficients » : une valeur par matière pour toute l'école, puis les exceptions de chaque classe. */
export function CoefficientsTab({
  classes,
  subjects,
}: {
  classes: ClassRow[];
  subjects: SubjectCoefficients[];
}) {
  const [params, setParams] = useSearchParams();
  const group = classes.find((c) => c.id === params.get('classe'));
  const shown = group ? subjects.filter((s) => s.taughtIn.includes(group.id)) : subjects;
  const valueOf = (s: SubjectCoefficients) => (group ? s.classes[group.id] : s.school);
  return (
    <>
      <label className="flex flex-wrap items-center gap-2 text-[13px] text-neutral-700">
        Régler pour
        <Select
          value={group?.id ?? ''}
          onChange={(event) =>
            setParams({
              tab: 'coefs',
              ...(event.target.value ? { classe: event.target.value } : {}),
            })
          }
          className="!w-auto"
        >
          <option value="">Toute l’école</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </label>
      <Section
        title={group ? `Coefficients · ${group.name}` : 'Coefficients de l’école'}
        className="max-w-2xl"
      >
        {!shown.length ? (
          <EmptyState
            icon="award"
            title="Aucune matière"
            text="Les matières apparaissent ici dès qu’un enseignant est affecté à une classe."
          />
        ) : (
          <Form method="post" key={group?.id ?? 'ecole'} className="flex flex-col gap-3">
            <input type="hidden" name="intent" value="coefficients" />
            <input type="hidden" name="classId" value={group?.id ?? ''} />
            <p className="text-[13.5px] text-neutral-700">
              {group
                ? 'Laissez vide pour garder le coefficient de l’école, affiché en gris.'
                : 'Ils valent pour toutes les classes, sauf celles qui ont leur propre valeur. Une case vide compte pour 1.'}
            </p>
            <ul>
              {shown.map((s) => (
                <li
                  key={s.subject}
                  className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-3 border-t border-divider py-2.5 text-[14px]"
                >
                  {s.subject}
                  <Input
                    name={`coef-${s.subject}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_COEFFICIENT}
                    step={1}
                    defaultValue={valueOf(s) ?? ''}
                    placeholder={String(group ? (s.school ?? 1) : 1)}
                    aria-label={`Coefficient de ${s.subject}`}
                    className="tnum text-right"
                  />
                </li>
              ))}
            </ul>
            <Button type="submit" icon="check">
              Enregistrer les coefficients
            </Button>
          </Form>
        )}
      </Section>
    </>
  );
}
