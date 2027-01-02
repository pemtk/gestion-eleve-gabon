import { useSearchParams } from 'react-router';
import { plural, TRIMESTER_LABELS, type ReportCardRow } from '@sge/shared';
import { EmptyState, PageHeader } from '~/components/blocks';
import { ReportCardTable } from '~/components/results/ReportCardTable';
import { ActionNotice, DialogForm, LinkButton, Section, Select } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/report-cards';

interface Data {
  classes: { id: string; name: string }[];
  years: string[];
  classId: string;
  year: string;
  trimester: string;
  rows: ReportCardRow[];
}

/** Noms des paramètres dans l'adresse, et leur nom dans l'API. */
const PARAMS = { classe: 'classId', annee: 'year', trimestre: 'trimester' } as const;

export async function loader({ request }: Route.LoaderArgs) {
  const asked = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  for (const [name, field] of Object.entries(PARAMS)) {
    const value = asked.get(name);
    if (value) query.set(field, value);
  }
  return (await spaceApi(request, 'ecole')).get<Data>(`/school/report-cards?${query}`);
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const period = { year: str(fd, 'year'), trimester: str(fd, 'trimester') };
  if (str(fd, 'intent') === 'appreciate')
    return run(
      () =>
        api.put(`/school/report-cards/${encodeURIComponent(str(fd, 'studentId'))}/appreciation`, {
          ...period,
          text: str(fd, 'text'),
        }),
      'Appréciation enregistrée.',
    );
  return run(
    () =>
      api.post<{ published: number }>('/school/report-cards/publish', {
        ...period,
        classId: str(fd, 'classId'),
      }),
    ({ published }) =>
      `${plural(published, 'bulletin publié', 'bulletins publiés')} : les élèves et leurs parents y ont accès dans l’application.`,
  );
}

/** Bulletins du trimestre, classe par classe : vérifier, apprécier, publier, imprimer. */
export default function ReportCards({ loaderData: d, actionData }: Route.ComponentProps) {
  const [, setParams] = useSearchParams();
  const current = { classe: d.classId, annee: d.year, trimestre: d.trimester };
  const picker = (
    label: string,
    name: keyof typeof PARAMS,
    options: readonly (readonly [value: string, label: string])[],
  ) => (
    <label className="flex items-center gap-2 text-[13px] text-neutral-700">
      {label}
      <Select
        value={current[name]}
        onChange={(event) => setParams({ ...current, [name]: event.target.value })}
        className="!w-auto"
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </Select>
    </label>
  );
  const waiting = d.rows.filter((row) => /^À /.test(row.status)).length;
  const graded = d.rows.some((row) => row.average !== null);
  const pdfLink = `/ecole/bulletins-scolaires.pdf?${new URLSearchParams(current)}`;
  return (
    <>
      <PageHeader
        kicker="Résultats › Bulletins"
        title="Bulletins"
        action={
          graded && (
            <div className="flex flex-wrap gap-2">
              <LinkButton variant="secondary" icon="printer" to={pdfLink} reloadDocument>
                Imprimer la classe
              </LinkButton>
              {waiting > 0 && (
                <DialogForm
                  variant="primary"
                  icon="send"
                  label={`Publier ${plural(waiting, 'bulletin')}`}
                  title={`Publier ${plural(waiting, 'bulletin')} ?`}
                  submit="Publier"
                  fields={{
                    intent: 'publish',
                    classId: d.classId,
                    year: d.year,
                    trimester: d.trimester,
                  }}
                >
                  <p className="text-[13.5px] text-neutral-700">
                    Les familles sont prévenues et voient la moyenne, le rang et le PDF. Le bulletin
                    ne change plus ensuite : si une note est corrigée, il passe à « À republier ».
                  </p>
                </DialogForm>
              )}
            </div>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {picker(
          'Classe',
          'classe',
          d.classes.map((c) => [c.id, c.name]),
        )}
        {picker('Trimestre', 'trimestre', Object.entries(TRIMESTER_LABELS))}
        {d.years.length > 1 &&
          picker(
            'Année',
            'annee',
            d.years.map((year) => [year, year]),
          )}
      </div>
      <ActionNotice result={actionData ?? undefined} />
      {d.rows.length ? (
        <ReportCardTable rows={d.rows} year={d.year} trimester={d.trimester} pdfLink={pdfLink} />
      ) : (
        <Section>
          <EmptyState
            icon="award"
            title="Aucun élève"
            text="Cette classe n’a aucun élève inscrit pour cette période."
          />
        </Section>
      )}
    </>
  );
}
