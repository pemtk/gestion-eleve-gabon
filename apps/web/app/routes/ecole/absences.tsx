import { useSearchParams } from 'react-router';
import { addDays, compareClassNames, todayIso } from '@sge/shared';
import { ABSENCE_COLUMNS, AbsenceLine, STATUS_LABEL } from '~/components/absences/AbsenceLine';
import { Pagination, PeriodPicker, PageHeader } from '~/components/blocks';
import { ActionNotice, Button, LinkButton, Section, Select, cx } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { dayParam, str } from '~/lib/form';
import { paginate } from '~/lib/paginate';
import type { AbsenceRow, SubscriptionInfo } from '~/lib/types';
import type { Route } from './+types/absences';

const PAGE_SIZE = 50;
/** Période affichée par défaut. */
const DEFAULT_DAYS = 30;

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const params = new URL(request.url).searchParams;
  const today = todayIso();
  const to = dayParam(params.get('au'), today);
  const from = dayParam(params.get('du'), addDays(to, -DEFAULT_DAYS));
  const [rows, sub] = await Promise.all([
    api.get<AbsenceRow[]>(`/school/absences?from=${from}&to=${to}`),
    api.get<SubscriptionInfo>('/school/subscription'),
  ]);
  const classe = params.get('classe') ?? '';
  const found = classe ? rows.filter((r) => r.className === classe) : rows;
  return {
    found,
    from,
    to,
    today,
    list: paginate(found, params.get('page'), PAGE_SIZE),
    classNames: [...new Set(rows.map((r) => r.className))].sort(compareClassNames),
    classe,
    exportOk: sub.features.stats,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const justification = str(fd, 'justification');
  return run(
    () =>
      api.patch<{ parentsNotified: number }>(`/school/absences/${str(fd, 'id')}`, {
        status: str(fd, 'status'),
        justification: justification || null,
      }),
    (r) =>
      r.parentsNotified
        ? 'Absence mise à jour : les parents sont prévenus de la correction.'
        : 'Absence mise à jour.',
  );
}

/** Absences et retards relevés par les enseignants, par période et par classe ; une correction prévient les parents. */
export default function Absences({ loaderData: d, actionData }: Route.ComponentProps) {
  const [, setParams] = useSearchParams();
  const exportCsv = () => {
    const csv = [
      'élève;classe;date;cours;statut;justification',
      ...d.found.map((r) =>
        [
          r.student,
          r.className,
          r.date,
          r.lesson,
          STATUS_LABEL[r.status],
          r.justification ?? '',
        ].join(';'),
      ),
    ].join('\n');
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' })),
      download: 'absences.csv',
    });
    a.click();
  };
  return (
    <>
      <PageHeader
        kicker="Vie scolaire"
        title="Absences et retards"
        action={
          d.exportOk ? (
            <Button variant="secondary" icon="download" onClick={exportCsv}>
              Exporter
            </Button>
          ) : (
            <LinkButton variant="secondary" icon="lock" to="/ecole/abonnement">
              Exporter (formule Standard)
            </LinkButton>
          )
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      <div className="flex flex-wrap items-center gap-3">
        <PeriodPicker type="date" name="du" label="Du" value={d.from} max={d.to} />
        <PeriodPicker type="date" name="au" label="au" value={d.to} max={d.today} />
        <label className="flex items-center gap-2 text-[13px] text-neutral-700">
          Classe
          <Select
            value={d.classe}
            onChange={(e) =>
              setParams((params) => {
                params.set('classe', e.target.value);
                params.delete('page');
                return params;
              })
            }
            className="!w-auto"
          >
            <option value="">Toutes les classes</option>
            {d.classNames.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </label>
        <span className="text-[13px] text-neutral-600">
          <span className="tnum">{d.found.length}</span>{' '}
          {d.found.length > 1 ? 'absences ou retards' : 'absence ou retard'}
        </span>
      </div>
      <Section className="overflow-x-auto !p-0">
        <div className="sm:min-w-[760px]">
          <div
            className={cx(
              'data-head',
              ABSENCE_COLUMNS,
              'border-b border-divider px-2 text-[11px] tracking-[.08em] text-neutral-700 uppercase',
            )}
          >
            {['Élève', 'Classe', 'Date', 'Cours', 'Statut', 'Justification', ''].map((h, i) => (
              <div key={i} className="px-2 py-2.5">
                {h}
              </div>
            ))}
          </div>
          {d.list.rows.map((r) => (
            <AbsenceLine key={r.id} row={r} />
          ))}
          {!d.found.length && (
            <div className="px-5 py-8 text-center italic text-neutral-600">
              Aucune absence pour cette sélection.
            </div>
          )}
        </div>
      </Section>
      <Pagination page={d.list.page} pages={d.list.pages} />
    </>
  );
}
