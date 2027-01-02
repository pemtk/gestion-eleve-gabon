import {
  todayIso,
  type LeaveRules,
  type MemberLeaves,
  type SchoolPermission,
  type SchoolAccess,
  type StaffBankDetails,
  type StaffContract,
  type StaffMember,
  type StaffStructure,
} from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { BankTab } from '~/components/staff/BankTab';
import { ContractsTab } from '~/components/staff/ContractsTab';
import { MemberLeavesTab } from '~/components/leave/MemberLeavesTab';
import { DepartureSection } from '~/components/staff/DepartureSection';
import { DocumentsTab } from '~/components/staff/DocumentsTab';
import { HistoryTab } from '~/components/staff/HistoryTab';
import { PhotoSection } from '~/components/staff/PhotoSection';
import { PortalSection } from '~/components/staff/PortalSection';
import { StaffForm } from '~/components/staff/StaffForm';
import { bankBody, contractBody, staffBody } from '~/components/staff/form-data';
import { ActionNotice, LinkButton, Tabs } from '~/components/ui';
import { ApiError, run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { invited } from '~/lib/manual-codes.server';
import { leaveAction } from '~/lib/leave-actions.server';
import { useSchoolAccess } from '~/lib/school-access';
import type { Route } from './+types/staff-member';

const TABS = ['dossier', 'contrats', 'banque', 'conges', 'documents', 'historique'] as const;
/** Onglets réservés à un droit particulier. */
const TAB_PERMISSIONS: Partial<Record<(typeof TABS)[number], SchoolPermission>> = {
  contrats: 'salary.read',
  banque: 'bank.manage',
  conges: 'leave.request',
};

/** Fiche d'un membre du personnel. Les contrats (et leurs montants) ne sont lus que si leur onglet est ouvert. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const wanted = new URL(request.url).searchParams.get('tab');
  const access = await api.get<SchoolAccess>('/school/access');
  const allowed = TABS.filter((name) => {
    const permission = TAB_PERMISSIONS[name];
    return !permission || access.permissions.includes(permission);
  });
  const tab = allowed.find((name) => name === wanted) ?? 'dossier';
  const path = `/school/staff/${encodeURIComponent(params.staffId)}`;
  try {
    const [member, structure, contracts, bank, leaves, leaveSettings] = await Promise.all([
      api.get<StaffMember>(path),
      tab === 'dossier' ? api.get<StaffStructure>('/school/staff-structure') : null,
      tab === 'contrats' ? api.get<StaffContract[]>(`${path}/contracts`) : null,
      tab === 'banque' ? api.get<{ details: StaffBankDetails | null }>(`${path}/bank`) : null,
      tab === 'conges' ? api.get<MemberLeaves>(`${path}/leaves`) : null,
      tab === 'conges' ? api.get<LeaveRules>('/school/leave-settings') : null,
    ]);
    return { tab, member, structure, contracts, bank, leaves, leaveSettings, today: todayIso() };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      throw new Response('Dossier introuvable.', { status: 404 });
    throw e;
  }
}

export async function action({ request, params }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  const member = `/school/staff/${encodeURIComponent(params.staffId)}`;
  const id = encodeURIComponent(str(fd, 'id'));
  switch (str(fd, 'intent')) {
    case 'update':
      return run(
        () => api.put(member, { ...staffBody(fd), reason: str(fd, 'reason') }),
        'Dossier enregistré.',
      );
    case 'archive':
      return run(
        () =>
          api.post(`${member}/archive`, { leftOn: str(fd, 'leftOn'), reason: str(fd, 'reason') }),
        'Départ enregistré : le dossier est archivé.',
      );
    case 'reactivate':
      return run(() => api.post(`${member}/reactivate`), 'Dossier réactivé.');
    case 'contract':
      return run(() => api.post(`${member}/contracts`, contractBody(fd)), 'Contrat ajouté.');
    case 'sign':
      return run(
        () => api.post(`/school/staff-contracts/${id}/sign`, { signedOn: str(fd, 'signedOn') }),
        'Contrat signé.',
      );
    case 'terminate':
      return run(
        () =>
          api.post(`/school/staff-contracts/${id}/terminate`, {
            terminatedOn: str(fd, 'terminatedOn'),
            reason: str(fd, 'reason'),
          }),
        'Rupture enregistrée.',
      );
    case 'removeContract':
      return run(() => api.del(`/school/staff-contracts/${id}`), 'Contrat supprimé.');
    case 'document':
      return run(async () => {
        const fileId = await api.uploadIfAny(fd, 'file', 'staff');
        if (!fileId) throw new ApiError(400, 'Choisissez un fichier à ajouter.');
        await api.post(`${member}/documents`, {
          category: str(fd, 'category'),
          label: str(fd, 'label'),
          fileId,
          visibleToStaff: str(fd, 'visible') === 'on',
        });
      }, 'Document ajouté.');
    case 'photo':
      return run(async () => {
        const fileId = await api.uploadIfAny(fd, 'photo', 'staff-photo');
        if (!fileId) throw new ApiError(400, 'Choisissez une photo.');
        await api.put(`${member}/photo`, { fileId });
      }, 'Photo enregistrée.');
    case 'removePhoto':
      return run(() => api.put(`${member}/photo`, { fileId: null }), 'Photo retirée.');
    case 'bank':
      return run(() => api.put(`${member}/bank`, bankBody(fd)), 'Coordonnées enregistrées.');
    case 'removeBank':
      return run(() => api.del(`${member}/bank`), 'Coordonnées supprimées.');
    case 'shareDocument':
      return run(
        () =>
          api.put(`/school/staff-documents/${id}/visibility`, {
            visibleToStaff: str(fd, 'visible') === 'on',
          }),
        'Partage du document modifié.',
      );
    case 'portalOpen':
      return run(
        () => api.post<{ invited: boolean; smsSent: boolean }>(`${member}/portal/open`),
        (r) =>
          r.invited
            ? invited(
                '« Mon dossier » est ouvert.',
                r.smsSent
                  ? 'Un SMS d’invitation est envoyé.'
                  : 'Le SMS n’est pas parti : renvoyez l’invitation dans quelques minutes.',
              )
            : '« Mon dossier » est ouvert dans l’espace habituel de cette personne.',
      );
    case 'portalClose':
      return run(() => api.post(`${member}/portal/close`), 'Accès à « Mon dossier » fermé.');
    case 'portalResend':
      return run(() => api.post(`${member}/portal/resend`), 'Invitation envoyée de nouveau.');
    case 'removeDocument':
      return run(() => api.del(`/school/staff-documents/${id}`), 'Document retiré.');
  }
  return leaveAction(api, fd, params.staffId);
}

export default function StaffMemberPage({ loaderData: d, actionData }: Route.ComponentProps) {
  const { member } = d;
  const { can } = useSchoolAccess();
  const active = !member.archivedAt;
  const editable = active && can('staff.write');
  const link = (tab: string) => `/ecole/personnel/${member.id}?tab=${tab}`;
  const tabs = [
    ['dossier', 'Dossier'],
    ['contrats', 'Contrats'],
    ['banque', 'Banque'],
    ['conges', 'Congés'],
    ['documents', 'Documents'],
    ['historique', 'Historique'],
  ] as const;
  return (
    <>
      <PageHeader
        kicker={`${member.number} · ${member.jobTitle}`}
        title={`${member.firstName} ${member.lastName}`}
        action={
          <LinkButton variant="secondary" to="/ecole/personnel" icon="arrow-left">
            Tout le personnel
          </LinkButton>
        }
      />
      <Tabs
        items={tabs
          .filter(([tab]) => {
            const permission = TAB_PERMISSIONS[tab];
            return !permission || can(permission);
          })
          .map(([tab, label]) => ({ to: link(tab), label, active: d.tab === tab }))}
      />
      <ActionNotice result={actionData ?? undefined} />
      {!active && (
        <DepartureSection member={member} today={d.today} allowed={can('staff.archive')} />
      )}
      {d.tab === 'dossier' && d.structure && (
        <>
          {editable && <PhotoSection key={member.photoFileId} member={member} />}
          {editable && can('salary.read') && <PortalSection member={member} />}
          <fieldset disabled={!editable} className="contents">
            <StaffForm
              key={member.events[0]?.id}
              structure={withCurrentManager(d.structure, member)}
              member={member}
              readOnly={!editable}
            />
          </fieldset>
          {active && can('staff.archive') && (
            <DepartureSection member={member} today={d.today} allowed />
          )}
        </>
      )}
      {d.contracts && (
        <ContractsTab
          contracts={d.contracts}
          editable={active && can('contracts.write')}
          today={d.today}
        />
      )}
      {d.bank && (
        <BankTab key={d.bank.details?.updatedAt} details={d.bank.details} editable={active} />
      )}
      {d.leaves && d.leaveSettings && (
        <MemberLeavesTab
          data={d.leaves}
          settings={d.leaveSettings}
          editable={active}
          canCredit={can('leave.approve')}
        />
      )}
      {d.tab === 'documents' && <DocumentsTab documents={member.documents} editable={editable} />}
      {d.tab === 'historique' && <HistoryTab events={member.events} />}
    </>
  );
}

/** Un responsable parti reste proposé, pour qu'un enregistrement ne l'efface pas sans le dire. */
function withCurrentManager(structure: StaffStructure, member: StaffMember): StaffStructure {
  if (!member.managerId || structure.managers.some((m) => m.id === member.managerId))
    return structure;
  const current = { id: member.managerId, name: `${member.manager} (parti)` };
  return { ...structure, managers: [...structure.managers, current] };
}
