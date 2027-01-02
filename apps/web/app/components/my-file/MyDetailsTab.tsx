import { Form, useNavigation } from 'react-router';
import { STAFF_CHANGE_FIELDS, STAFF_CHANGE_LABELS, type MyStaffFile } from '@sge/shared';
import { Button, Field, Input, Notice, Section } from '~/components/ui';
import { StaffPhoto } from '~/components/staff/StaffPhoto';
import { dateLabel, dayLabel } from '~/lib/date';

/** Poste, affectation et coordonnées ; une correction part en demande, que l'école valide. */
export function MyDetailsTab({ file }: { file: MyStaffFile }) {
  const busy = useNavigation().state !== 'idle';
  const { change } = file;
  const pending = change?.status === 'Demandé' ? change : null;
  const wanted = new Map(pending?.changes.map(({ field, to }) => [field, to]));
  const rows = [
    ['Matricule', file.number],
    ['Fonction', file.jobTitle],
    ['Catégorie', file.category],
    ['Statut', file.status],
    ['Date de recrutement', dateLabel(file.hiredOn)],
    ['Campus', file.campus ?? '—'],
    ['Département', file.department ?? '—'],
    ['Responsable', file.manager ?? '—'],
  ];
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Section title="Mon poste">
        {file.photoFileId && (
          <div className="mb-3">
            <StaffPhoto person={file} size={84} />
          </div>
        )}
        <dl className="tnum text-[14px]">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex justify-between gap-4 border-b border-divider py-2.5 last:border-b-0"
            >
              <dt className="text-neutral-700">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Mes coordonnées">
        {change && (
          <div className="tnum mb-4">
            <Notice tone="info">
              {pending
                ? `Demande envoyée le ${dayLabel(change.createdAt)} : l’école doit encore répondre.`
                : `Votre dernière demande est au statut «\u00a0${change.status}\u00a0»${change.note && ` : ${change.note}`}.`}
            </Notice>
          </div>
        )}
        <Form method="post">
          <fieldset disabled={!!pending || busy} className="flex flex-col gap-3.5">
            <input type="hidden" name="intent" value="change" />
            {STAFF_CHANGE_FIELDS.map((field) => (
              <Field key={field} label={STAFF_CHANGE_LABELS[field]}>
                <Input
                  name={field}
                  type={field === 'email' ? 'email' : /phone/i.test(field) ? 'tel' : 'text'}
                  defaultValue={wanted.get(field) ?? file[field]}
                />
              </Field>
            ))}
            {!pending && (
              <Button type="submit" icon="send">
                Demander la modification
              </Button>
            )}
          </fieldset>
        </Form>
        <p className="mt-3 text-[12.5px] text-neutral-600">
          Changer ce numéro ne change pas celui de votre connexion à Scovia.
        </p>
      </Section>
    </div>
  );
}
