import {
  STAFF_CHANGE_FIELDS,
  todayIso,
  type MyLeaves,
  type MyPay,
  type MyPresence,
  type MyStaffFile,
  type StaffContract,
} from '@sge/shared';
import { EmptyState, PageHeader } from '~/components/blocks';
import { MyContractsTab } from '~/components/my-file/MyContractsTab';
import { MyDetailsTab } from '~/components/my-file/MyDetailsTab';
import { MyDocumentsTab } from '~/components/my-file/MyDocumentsTab';
import { MyLeavesTab } from '~/components/my-file/MyLeavesTab';
import { MyPayTab } from '~/components/my-file/MyPayTab';
import { MyPresenceTab } from '~/components/my-file/MyPresenceTab';
import { ActionNotice, Tabs } from '~/components/ui';
import { ApiError, run, spaceApi } from '~/lib/api.server';
import { monthParam, str } from '~/lib/form';
import { fileSpaceOf } from '~/lib/my-file';
import type { Route } from './+types/file';

const TABS = [
  ['dossier', 'Mes informations'],
  ['paie', 'Bulletins et paiements'],
  ['conges', 'Congés'],
  ['presences', 'Présences'],
  ['contrats', 'Contrats'],
  ['documents', 'Documents'],
] as const;

/** « Mon dossier » : ce que la personne connectée peut lire d'elle-même et demander à l'école. */
export async function loader({ request, url }: Route.LoaderArgs) {
  const { space, home } = fileSpaceOf(url.pathname);
  const api = await spaceApi(request, space);
  const tab = TABS.find(([name]) => name === url.searchParams.get('tab'))?.[0] ?? 'dossier';
  const today = todayIso();
  const month = monthParam(url.searchParams.get('mois'), today);
  try {
    const [file, pay, leaves, presence, contracts] = await Promise.all([
      api.get<MyStaffFile>('/me/staff'),
      tab === 'paie' ? api.get<MyPay>('/me/staff/pay') : null,
      tab === 'conges' ? api.get<MyLeaves>('/me/staff/leaves') : null,
      tab === 'presences' ? api.get<MyPresence>(`/me/staff/presence/${month}`) : null,
      tab === 'contrats' ? api.get<StaffContract[]>('/me/staff/contracts') : null,
    ]);
    return {
      closed: false as const,
      home,
      tab,
      today,
      month,
      file,
      pay,
      leaves,
      presence,
      contracts,
    };
  } catch (e) {
    // Dossier non ouvert par l'école : la page l'explique au lieu d'afficher une erreur.
    if (e instanceof ApiError && e.status === 404) return { closed: true as const };
    throw e;
  }
}

export async function action({ request, url }: Route.ActionArgs) {
  const api = await spaceApi(request, fileSpaceOf(url.pathname).space);
  const fd = await request.formData();
  switch (str(fd, 'intent')) {
    case 'change':
      return run(
        () =>
          api.post(
            '/me/staff/changes',
            Object.fromEntries(STAFF_CHANGE_FIELDS.map((field) => [field, str(fd, field)])),
          ),
        'Demande envoyée : vos coordonnées changeront après l’accord de l’école.',
      );
    case 'leave':
      return run(
        () =>
          api.post('/me/staff/leaves', {
            type: str(fd, 'type'),
            startDate: str(fd, 'startDate'),
            endDate: str(fd, 'endDate'),
            reason: str(fd, 'reason'),
          }),
        'Demande de congé envoyée à l’école.',
      );
    case 'cancelLeave':
      return run(
        () => api.post(`/me/staff/leaves/${encodeURIComponent(str(fd, 'id'))}/cancel`),
        'Demande retirée.',
      );
  }
  return null;
}

export default function MyFile({ loaderData: d, actionData }: Route.ComponentProps) {
  if (d.closed)
    return (
      <>
        <PageHeader kicker="Personnel" title="Mon dossier" />
        <EmptyState
          icon="folder-open"
          title="Votre dossier n’est pas ouvert"
          text="Demandez à l’administration de votre école d’ouvrir l’accès à « Mon dossier »."
        />
      </>
    );
  const { file } = d;
  return (
    <>
      <PageHeader
        kicker={`${file.number} · ${file.jobTitle}`}
        title={`${file.firstName} ${file.lastName}`}
      />
      <Tabs
        items={TABS.map(([name, label]) => ({
          to: `${d.home}?tab=${name}`,
          label,
          active: d.tab === name,
        }))}
      />
      <ActionNotice result={actionData ?? undefined} />
      {d.tab === 'dossier' && <MyDetailsTab key={file.change?.id} file={file} />}
      {d.pay && <MyPayTab pay={d.pay} home={d.home} />}
      {d.leaves && <MyLeavesTab data={d.leaves} />}
      {d.presence && (
        <MyPresenceTab
          presence={d.presence}
          month={d.month}
          today={d.today}
          teaches={file.teaches}
        />
      )}
      {d.contracts && <MyContractsTab contracts={d.contracts} today={d.today} />}
      {d.tab === 'documents' && <MyDocumentsTab documents={file.documents} />}
    </>
  );
}
