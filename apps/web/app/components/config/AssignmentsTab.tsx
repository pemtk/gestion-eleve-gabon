import { useState } from 'react';
import { Form } from 'react-router';
import { Icon } from '~/components/icon';
import {
  Button,
  DialogForm,
  Field,
  Input,
  Notice,
  Section,
  Select,
  Tag,
  Toggle,
} from '~/components/ui';
import type { ClassRow, TeacherRow } from '~/lib/types';
import type { Assignment, Year } from './types';

interface Props {
  /** Année en cours ; absente tant qu'aucune n'est activée. */
  year: Year | undefined;
  classes: ClassRow[];
  teachers: TeacherRow[];
  assignments: Assignment[];
}

/** Onglet « Affectations » : qui enseigne quoi, dans quelle classe, pour l'année en cours. */
export function AssignmentsTab({ year, classes, teachers, assignments }: Props) {
  const [principal, setPrincipal] = useState(false);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Section className="overflow-x-auto !p-0">
        <div className="sm:min-w-[520px]">
          <div className="data-head [--cols:1.3fr_.9fr_1.1fr_1.1fr_.4fr] border-b border-divider px-2 text-[11px] tracking-[.08em] text-neutral-700 uppercase">
            {['Enseignant', 'Classe', 'Matière', 'Rôle', ''].map((h) => (
              <div key={h} className="px-2 py-2.5">
                {h}
              </div>
            ))}
          </div>
          {assignments.map((a) => (
            <div
              key={a.id}
              className="data-row [--cols:1.3fr_.9fr_1.1fr_1.1fr_.4fr] items-center border-b border-divider px-2 py-2.5 text-[13.5px]"
            >
              <div className="px-2">{a.teacher}</div>
              <div data-label="Classe" className="px-2">
                {a.className}
              </div>
              <div data-label="Matière" className="px-2">
                {a.subject}
              </div>
              <div data-label="Rôle" className="px-2">
                {a.principal ? (
                  <Tag tone="hi">Professeur principal</Tag>
                ) : (
                  <span className="text-neutral-700">Enseignant</span>
                )}
              </div>
              <div className="px-2">
                <DialogForm
                  variant="ghost"
                  label={<Icon name="trash-2" size={15} />}
                  ariaLabel={`Retirer ${a.teacher} de ${a.className} en ${a.subject}`}
                  title="Retirer cette affectation ?"
                  submit="Retirer"
                  fields={{ intent: 'unassign', id: a.id }}
                >
                  <p className="text-[13.5px] text-neutral-700">
                    {a.teacher} ne verra plus la classe {a.className} en {a.subject}. Ses tâches et
                    ses notes restent visibles.
                  </p>
                </DialogForm>
              </div>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Nouvelle affectation">
        {!year ? (
          <Notice tone="info">
            Activez d’abord une année scolaire : une affectation vaut pour l’année en cours.
          </Notice>
        ) : (
          <Form method="post" className="flex flex-col gap-3">
            <input type="hidden" name="intent" value="assign" />
            <input type="hidden" name="year" value={year.label} />
            <Field label="Enseignant">
              <Select name="teacherId" required>
                {teachers
                  .filter((t) => t.status === 'Activé')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Classe">
              <Select name="classId" required>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Matière">
              <Input name="subject" placeholder="Ex. Mathématiques" required />
            </Field>
            <Field label="Année scolaire">
              <Input value={year.label} readOnly />
            </Field>
            <Toggle
              name="principal"
              label="Professeur principal"
              checked={principal}
              onChange={setPrincipal}
            />
            <Button type="submit" icon="plus">
              Enregistrer
            </Button>
          </Form>
        )}
      </Section>
    </div>
  );
}
