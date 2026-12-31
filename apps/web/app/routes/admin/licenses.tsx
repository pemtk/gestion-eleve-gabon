import { oneYearAfter, todayIso, type LicenseDecision, type LicenseRegister } from '@sge/shared';
import { EmptyState, PageHeader } from '~/components/blocks';
import { LicenseCard } from '~/components/licensing/LicenseCard';
import { LicenseForm } from '~/components/licensing/LicenseForm';
import { ActionNotice, Notice, Section } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/licenses';

export async function loader({ request, url }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'admin');
  const register = await api.get<LicenseRegister>('/admin/licenses');
  const renewed =
    register.licenses.find(({ id }) => id === url.searchParams.get('renouveler')) ?? null;
  // Un renouvellement en avance commence tout de suite et ajoute un an à la fin en cours.
  const today = todayIso();
  const from = renewed && renewed.expiresAt > today ? renewed.expiresAt : today;
  return { ...register, renewed, startsAt: today, expiresAt: oneYearAfter(from) };
}

const numberOrNull = (fd: FormData, key: string) => (str(fd, key) ? Number(str(fd, key)) : null);
const DECIDED: Record<string, string> = {
  Active: 'Licence rétablie.',
  Suspendue: 'Licence suspendue : son fichier n’est plus proposé.',
  Révoquée: 'Licence révoquée.',
};

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'admin');
  const fd = await request.formData();
  if (str(fd, 'intent') === 'decide') {
    const decision = str(fd, 'decision') as LicenseDecision;
    return run(
      () => api.post(`/admin/licenses/${str(fd, 'id')}/decision`, { decision }),
      DECIDED[decision] ?? 'Décision enregistrée.',
    );
  }
  return run(
    () =>
      api.post('/admin/licenses', {
        client: str(fd, 'client'),
        installationId: str(fd, 'installationId'),
        startsAt: str(fd, 'startsAt'),
        expiresAt: str(fd, 'expiresAt'),
        graceDays: str(fd, 'graceDays'),
        maxUsers: numberOrNull(fd, 'maxUsers'),
        maxVersion: numberOrNull(fd, 'maxVersion'),
        modules: fd.getAll('modules').map(String),
      }),
    'Licence émise. Téléchargez son fichier et envoyez-le au client.',
  );
}

/** Registre de l'éditeur : licences des installations clientes. */
export default function Licenses({ loaderData: d, actionData }: Route.ComponentProps) {
  return (
    <>
      <PageHeader kicker="Licences" title="Installations chez les clients" />
      <ActionNotice result={actionData ?? undefined} />
      {!d.ready && (
        <Notice tone="info">
          Pour émettre une licence, il faut d’abord créer la clé de signature et la donner au
          serveur (LICENSE_PRIVATE_KEY). Le guide « deploy/local » explique comment faire.
        </Notice>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {d.licenses.map((license) => (
            <LicenseCard key={license.id} license={license} />
          ))}
          {!d.licenses.length && (
            <Section>
              <EmptyState
                icon="badge-check"
                title="Aucune licence émise"
                text="Chaque école qui installe Scovia sur son propre serveur a besoin d’une licence."
              />
            </Section>
          )}
          <p className="text-[12.5px] text-neutral-600">
            Le serveur du client fonctionne sans Internet : une suspension ou une révocation
            n’arrête pas une licence déjà installée. Elle empêche son renouvellement, et
            l’installation passe en consultation seule à la fin prévue.
          </p>
        </div>
        {d.ready && (
          <LicenseForm
            key={`${d.renewed?.id}-${d.licenses.length}`}
            renewed={d.renewed}
            startsAt={d.startsAt}
            expiresAt={d.expiresAt}
          />
        )}
      </div>
    </>
  );
}
