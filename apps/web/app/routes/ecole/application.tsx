import { redirect } from 'react-router';
import {
  HIRED,
  isOpenApplication,
  todayIso,
  type ApplicationDetail,
  type RecruitmentBoard,
  type StaffStructure,
} from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { ApplicationDocuments } from '~/components/recruitment/ApplicationDocuments';
import { ApplicationForm } from '~/components/recruitment/ApplicationForm';
import { DecisionPanel } from '~/components/recruitment/DecisionPanel';
import { applicationBody } from '~/components/recruitment/form-data';
import { HireForm } from '~/components/recruitment/HireForm';
import { InterviewsSection } from '~/components/recruitment/InterviewsSection';
import { RemoveApplication } from '~/components/recruitment/RemoveApplication';
import { ActionNotice, LinkButton, Notice, Section } from '~/components/ui';
import { optional } from '~/components/staff/form-data';
import { ApiError, run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useSchoolAccess } from '~/lib/school-access';
import type { Route } from './+types/application';

/** Une candidature : coordonnées, pièces, entretiens, décision et embauche. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const id = encodeURIComponent(params.applicationId);
  const [application, board, structure] = await Promise.all([
    api.get<ApplicationDetail>(`/school/job-applications/${id}`),
    api.get<RecruitmentBoard>('/school/recruitment'),
    api.get<StaffStructure>('/school/staff-structure'),
  ]);
  return { application, openings: board.openings, structure, today: todayIso() };
}

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const path = `/school/job-applications/${encodeURIComponent(params.applicationId)}`;
  const id = encodeURIComponent(str(fd, 'id'));
  switch (str(fd, 'intent')) {
    case 'updateApplication':
      return run(() => api.put(path, applicationBody(fd)), 'Candidature modifiée.');
    case 'decide':
      return run(
        () => api.post(`${path}/decide`, { status: str(fd, 'status'), note: str(fd, 'note') }),
        'Décision enregistrée.',
      );
    case 'interview':
      return run(
        () =>
          api.post(`${path}/interviews`, {
            date: str(fd, 'date'),
            time: str(fd, 'time'),
            place: str(fd, 'place'),
            interviewers: str(fd, 'interviewers'),
          }),
        'Entretien prévu.',
      );
    case 'rate':
      return run(
        () =>
          api.put(`/school/job-interviews/${id}/result`, {
            rating: Number(str(fd, 'rating')),
            summary: str(fd, 'summary'),
          }),
        'Évaluation enregistrée.',
      );
    case 'cancelInterview':
      return run(() => api.del(`/school/job-interviews/${id}`), 'Entretien annulé.');
    case 'document':
      return run(async () => {
        const fileId = await api.uploadIfAny(fd, 'file', 'staff');
        if (!fileId) throw new ApiError(400, 'Choisissez un fichier.');
        await api.post(`${path}/documents`, {
          category: str(fd, 'category'),
          label: str(fd, 'label'),
          fileId,
        });
      }, 'Pièce ajoutée.');
    case 'removeDocument':
      return run(() => api.del(`/school/job-application-documents/${id}`), 'Pièce retirée.');
    case 'hire':
      return run(async () => {
        const { staffId } = await api.post<{ staffId: string }>(`${path}/hire`, {
          jobTitle: str(fd, 'jobTitle'),
          category: str(fd, 'category'),
          hiredOn: str(fd, 'hiredOn'),
          campusId: optional(fd, 'campusId'),
          departmentId: optional(fd, 'departmentId'),
        });
        throw redirect(`/ecole/personnel/${staffId}?tab=contrats`);
      }, '');
    case 'remove':
      return run(async () => {
        await api.del(path);
        throw redirect('/ecole/recrutement');
      }, '');
  }
  return null;
}

export default function Application({ loaderData: d, actionData }: Route.ComponentProps) {
  const { application } = d;
  const { can } = useSchoolAccess();
  const hired = application.status === HIRED;
  return (
    <>
      <PageHeader
        kicker={`Recrutement · ${application.opening ?? 'Candidature spontanée'}`}
        title={`${application.firstName} ${application.lastName}`}
        action={
          <LinkButton variant="secondary" to="/ecole/recrutement" icon="arrow-left">
            Candidatures
          </LinkButton>
        }
      />
      <ActionNotice result={actionData ?? undefined} />
      {hired && application.staffId && (
        <Notice tone="info">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex-1">
              Cette personne est embauchée. Ses pièces et ses coordonnées sont dans son dossier.
            </span>
            <LinkButton variant="secondary" to={`/ecole/personnel/${application.staffId}`}>
              Ouvrir son dossier
            </LinkButton>
          </div>
        </Notice>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex flex-col gap-5">
          {application.status === 'Retenue' && can('staff.write') && (
            <HireForm application={application} structure={d.structure} today={d.today} />
          )}
          {!hired && <DecisionPanel key={application.status} application={application} />}
          <InterviewsSection
            interviews={application.interviews}
            editable={!hired}
            canPlan={isOpenApplication(application.status)}
          />
        </div>
        <div className="flex flex-col gap-5">
          {!hired && (
            <>
              <ApplicationDocuments documents={application.documents} editable />
              <Section title="Candidature">
                <ApplicationForm openings={d.openings} application={application} today={d.today} />
              </Section>
              <RemoveApplication name={`${application.firstName} ${application.lastName}`} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
