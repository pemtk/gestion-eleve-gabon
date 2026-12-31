import {
  REPORT_FORMATS,
  STAFF_REPORT_KINDS,
  STAFF_REPORTS,
  reportFilterSchema,
  todayIso,
  type SchoolAccess,
  type StaffReport,
  type StaffReportOptions,
} from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { ReportFilters } from '~/components/reports/ReportFilters';
import { ReportTable } from '~/components/reports/ReportTable';
import { LinkButton, Notice, Tabs } from '~/components/ui';
import { spaceApi } from '~/lib/api.server';
import { reportFilter, reportQuery } from '~/lib/report-query';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/staff-reports';

const FORMAT_LABELS = { pdf: 'PDF', xlsx: 'Excel', csv: 'CSV' } as const;

/** Rapports du personnel : un onglet par rapport permis, des filtres, et le même contenu en PDF, Excel ou CSV. */
export async function loader({ request, url }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const params = url.searchParams;
  const access = await api.get<SchoolAccess>('/school/access');
  const kinds = STAFF_REPORT_KINDS.filter((kind) =>
    access.permissions.includes(STAFF_REPORTS[kind].permission),
  );
  const kind = kinds.find((name) => name === params.get('rapport')) ?? kinds[0];
  if (!kind) throw new Response('Aucun rapport n’est ouvert à votre accès.', { status: 403 });
  const today = todayIso();
  const filter = reportFilter(params, today);
  const query = reportQuery(filter);
  const [report, options] = await Promise.all([
    api.get<StaffReport>(`/school/staff-reports/${kind}?${query}`),
    api.get<StaffReportOptions>('/school/staff-report-options'),
  ]);
  // Période refusée (à l'envers ou trop longue) : la page dit pourquoi elle montre l'année en cours.
  const asked = params.has('from')
    ? reportFilterSchema.safeParse({ from: params.get('from'), to: params.get('to') })
    : null;
  const problem = asked && !asked.success ? (asked.error.issues[0]?.message ?? null) : null;
  return { kinds, kind, filter, query, report, options, today, problem };
}

export default function StaffReports({ loaderData: d }: Route.ComponentProps) {
  const school = useSchoolName();
  return (
    <>
      <PageHeader
        kicker={`Personnel · ${school}`}
        title="Rapports"
        action={
          d.report.rows.length > 0 &&
          REPORT_FORMATS.map((format) => (
            <LinkButton
              key={format}
              to={`/ecole/rapport/${d.kind}/${format}?${d.query}`}
              reloadDocument
              icon="download"
              variant={format === 'pdf' ? 'primary' : 'secondary'}
            >
              {FORMAT_LABELS[format]}
            </LinkButton>
          ))
        }
      />
      <Tabs
        items={d.kinds.map((kind) => ({
          to: `/ecole/rapports?rapport=${kind}&${d.query}`,
          label: STAFF_REPORTS[kind].label,
          active: kind === d.kind,
        }))}
      />
      <p className="text-[14px] text-neutral-700">{STAFF_REPORTS[d.kind].about}</p>
      <ReportFilters kind={d.kind} filter={d.filter} options={d.options} today={d.today} />
      {d.problem && <Notice tone="error">{d.problem} L’année en cours est affichée.</Notice>}
      <ReportTable report={d.report} />
    </>
  );
}
