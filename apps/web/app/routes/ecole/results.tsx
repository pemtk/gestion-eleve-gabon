import { useState } from 'react';
import { useFetcher, useSearchParams } from 'react-router';
import { formatGrade } from '@sge/shared';
import { EmptyState, PageHeader } from '~/components/blocks';
import { CorrectGradeDialog, type GradeRow } from '~/components/results/CorrectGradeDialog';
import { Button, Notice, Section, Select, Tag } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/results';

type Data = {
  evaluations: {
    id: string;
    label: string;
    subject: string;
    trimester: string;
    className: string;
  }[];
  evaluationId: string | null;
  className: string;
  subject: string;
  term: string;
  evaluation: string;
  average: number | null;
  rows: GradeRow[];
  /** Années qui ont des notes, et celle qui est affichée. */
  years: string[];
  year: string;
};

export async function loader({ request }: Route.LoaderArgs) {
  const asked = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  for (const name of ['year', 'evaluation']) {
    const value = asked.get(name);
    if (value) query.set(name, value);
  }
  return (await spaceApi(request, 'ecole')).get<Data>(`/school/results?${query}`);
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const value = Number(str(fd, 'value').replace(',', '.'));
  return run(
    () =>
      api.post(`/school/results/${str(fd, 'id')}/correct`, { value, reason: str(fd, 'reason') }),
    'Note corrigée : l’élève et le parent la voient tout de suite.',
  );
}

/** Notes publiées d'une évaluation, par année scolaire ; une correction est motivée et visible tout de suite. */
export default function Results({ loaderData: d }: Route.ComponentProps) {
  const [target, setTarget] = useState<GradeRow | null>(null);
  const f = useFetcher<{ ok: boolean; error?: string; message?: string }>();
  const [, setParams] = useSearchParams();
  const yearPicker = d.years.length > 1 && (
    <label className="flex items-center gap-2 text-[13px] text-neutral-700">
      Année scolaire
      <Select
        value={d.year}
        onChange={(e) => setParams({ year: e.target.value })}
        className="tnum !w-auto"
      >
        {d.years.map((year) => (
          <option key={year}>{year}</option>
        ))}
      </Select>
    </label>
  );
  if (!d.evaluationId) {
    return (
      <>
        <PageHeader kicker="Résultats › Notes" title="Résultats" />
        {yearPicker}
        <Section>
          <EmptyState
            icon="award"
            title="Aucune note publiée"
            text="Les notes apparaissent ici dès qu’un enseignant les publie depuis son application."
          />
        </Section>
      </>
    );
  }
  return (
    <>
      <PageHeader
        kicker="Résultats › Notes"
        title={`${d.subject} · ${d.className}`}
        period={d.term}
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {yearPicker}
        <label className="flex flex-wrap items-center gap-2 text-[13px] text-neutral-700">
          Évaluation
          <Select
            value={d.evaluationId}
            onChange={(e) => setParams({ year: d.year, evaluation: e.target.value })}
            className="max-w-full sm:!w-auto"
          >
            {d.evaluations.map((e) => (
              <option key={e.id} value={e.id}>
                {e.className} · {e.subject} · {e.label}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {f.data?.ok && <Notice>{f.data.message}</Notice>}
      {f.data && !f.data.ok && <Notice tone="error">{f.data.error}</Notice>}
      <Section
        title={d.evaluation}
        note={
          <>
            Moyenne de la classe{' '}
            <span className="tnum font-heading text-[20px] text-text">
              {d.average === null ? '–' : formatGrade(d.average)}
            </span>{' '}
            /20
          </>
        }
        className="overflow-x-auto"
      >
        <div className="sm:min-w-[520px]">
          <div className="data-head [--cols:1.6fr_.8fr_.8fr_1.2fr_.7fr] border-b border-divider text-[11px] tracking-[.08em] text-neutral-700 uppercase">
            {['Élève', 'Note', 'Coef.', 'État', ''].map((h, i) => (
              <div key={i} className="px-2 py-2.5">
                {h}
              </div>
            ))}
          </div>
          {d.rows.map((r) => (
            <div
              key={r.id ?? r.student}
              className="data-row [--cols:1.6fr_.8fr_.8fr_1.2fr_.7fr] items-center border-b border-divider text-[13.5px]"
            >
              <div className="px-2 py-2.5">{r.student}</div>
              <div data-label="Note" className="tnum px-2 font-heading text-[20px]">
                {r.value === null ? (
                  '–'
                ) : (
                  <span>
                    {formatGrade(r.value)}
                    <span className="text-[13px] text-neutral-600">/20</span>
                  </span>
                )}
              </div>
              <div data-label="Coefficient" className="tnum px-2">
                {r.coefficient}
              </div>
              <div data-label="État" className="px-2">
                {r.value === null ? (
                  <Tag>Non saisie</Tag>
                ) : r.history.length ? (
                  <Tag tone="warn">Corrigée</Tag>
                ) : (
                  <Tag tone="hi">Publiée</Tag>
                )}
              </div>
              <div className="px-2">
                {r.value !== null && r.id && (
                  <Button variant="ghost" onClick={() => setTarget(r)}>
                    Corriger
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Section>
      <CorrectGradeDialog target={target} fetcher={f} onClose={() => setTarget(null)} />
    </>
  );
}
