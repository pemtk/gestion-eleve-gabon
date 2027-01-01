import { useState } from 'react';
import { Button, DialogForm, Section, Tag } from '~/components/ui';
import { dateLabel } from '~/lib/date';
import { nextYear } from './next-year';
import type { Year } from './types';
import { YearForm } from './YearForm';

/** Années scolaires : chacune garde ses trimestres et ses notes ; activer la suivante n'efface pas la précédente. */
export function YearsTab({ years }: { years: Year[] }) {
  const [editing, setEditing] = useState<string | null>(years.length ? null : 'new');
  const edited = years.find((year) => year.id === editing);
  return (
    <>
      {!!years.length && (
        <Section title="Années scolaires">
          {years.map((year) => (
            <div
              key={year.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-divider py-3"
            >
              <div className="min-w-48 flex-1">
                <div className="tnum text-[15px] font-semibold">{year.label}</div>
                <div className="tnum text-[12.5px] text-neutral-700">
                  Du {dateLabel(year.start)} au {dateLabel(year.end)}
                </div>
              </div>
              <Tag tone={year.active ? 'hi' : 'n'}>{year.active ? 'En cours' : 'Non active'}</Tag>
              <Button variant="ghost" icon="pencil" onClick={() => setEditing(year.id)}>
                Modifier
              </Button>
              {!year.active && (
                <DialogForm
                  label="Activer"
                  icon="power"
                  title={`Activer l’année ${year.label}`}
                  submit="Activer"
                  fields={{ intent: 'activateYear', id: year.id }}
                >
                  <p className="text-[13.5px] text-neutral-700">
                    Les nouvelles notes iront dans cette année et les affectations des enseignants y
                    sont reconduites. Les notes des autres années restent consultables. Pensez
                    ensuite à changer les élèves de classe.
                  </p>
                </DialogForm>
              )}
            </div>
          ))}
        </Section>
      )}
      {editing ? (
        <YearForm
          key={editing}
          year={edited ?? nextYear(years[0])}
          onCancel={years.length ? () => setEditing(null) : undefined}
        />
      ) : (
        <div>
          <Button icon="plus" onClick={() => setEditing('new')}>
            Nouvelle année scolaire
          </Button>
        </div>
      )}
    </>
  );
}
