import { Form } from 'react-router';
import { Icon } from '~/components/icon';
import { Button, DialogForm, Section } from '~/components/ui';
import type { ClassRow } from '~/lib/types';
import { ClassFields } from './ClassFields';

/** Onglet « Classes » : créer, modifier, et supprimer une classe qui n'a jamais servi. */
export function ClassesTab({ classes }: { classes: ClassRow[] }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Section className="overflow-x-auto !p-0">
        <div className="sm:min-w-[480px]">
          <div className="data-head [--cols:1.3fr_1fr_.8fr_.8fr_.8fr] border-b border-divider px-2 text-[11px] tracking-[.08em] text-neutral-700 uppercase">
            {['Classe', 'Niveau', 'Effectif', 'Capacité', ''].map((h) => (
              <div key={h} className="px-2 py-2.5">
                {h}
              </div>
            ))}
          </div>
          {classes.map((c) => (
            <div
              key={c.id}
              className="data-row [--cols:1.3fr_1fr_.8fr_.8fr_.8fr] items-center border-b border-divider px-2 py-1.5 text-[13.5px]"
            >
              <div className="px-2">{c.name}</div>
              <div data-label="Niveau" className="px-2">
                {c.level}
              </div>
              <div data-label="Effectif" className="tnum px-2">
                {c.students}
              </div>
              <div data-label="Capacité" className="tnum px-2">
                {c.capacity}
              </div>
              <div className="flex px-2">
                <DialogForm
                  variant="ghost"
                  label={<Icon name="pencil" size={15} />}
                  ariaLabel={`Modifier la classe ${c.name}`}
                  title={`Classe ${c.name}`}
                  submit="Enregistrer"
                  fields={{ intent: 'updateClass', id: c.id }}
                >
                  <ClassFields row={c} />
                </DialogForm>
                {!c.students && (
                  <DialogForm
                    variant="ghost"
                    label={<Icon name="trash-2" size={15} />}
                    ariaLabel={`Supprimer la classe ${c.name}`}
                    title={`Supprimer la classe ${c.name} ?`}
                    submit="Supprimer"
                    fields={{ intent: 'deleteClass', id: c.id }}
                  >
                    <p className="text-[13.5px] text-neutral-700">
                      Une classe qui a déjà servi (notes, tâches, appels, cours) est conservée.
                    </p>
                  </DialogForm>
                )}
              </div>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Nouvelle classe">
        <Form method="post" className="flex flex-col gap-3">
          <input type="hidden" name="intent" value="class" />
          <ClassFields key={classes.length} />
          <Button type="submit" icon="plus">
            Enregistrer
          </Button>
        </Form>
      </Section>
    </div>
  );
}
