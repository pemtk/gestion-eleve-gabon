import { useFetcher } from 'react-router';
import type { TwoStepSetup, TwoStepStatus, WebSpace } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { ActivePanel } from '~/components/two-step/ActivePanel';
import { RecoveryCodes } from '~/components/two-step/RecoveryCodes';
import { SetupPanel } from '~/components/two-step/SetupPanel';
import { Notice } from '~/components/ui';
import { ApiError, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { SecurityResult } from '~/lib/two-step';
import type { Route } from './+types/security';

/** La page est la même dans chaque espace : le premier segment de l'adresse dit lequel. */
const spaceOf = (url: URL) => url.pathname.split('/')[1] as WebSpace;

export async function loader({ request, url }: Route.LoaderArgs) {
  const api = await spaceApi(request, spaceOf(url));
  return api.get<TwoStepStatus>('/me/two-step');
}

export async function action({ request, url }: Route.ActionArgs): Promise<SecurityResult> {
  const api = await spaceApi(request, spaceOf(url));
  const fd = await request.formData();
  const code = str(fd, 'code');
  try {
    switch (str(fd, 'intent')) {
      case 'setup': {
        // Le mot de passe part tel quel : un espace en fait partie.
        const password = String(fd.get('password') ?? '');
        return { setup: await api.post<TwoStepSetup>('/me/two-step/setup', { password }) };
      }
      case 'confirm':
      case 'codes': {
        const path = str(fd, 'intent') === 'confirm' ? 'confirm' : 'recovery-codes';
        const res = await api.post<{ recoveryCodes: string[] }>(`/me/two-step/${path}`, { code });
        return { codes: res.recoveryCodes };
      }
      case 'disable':
        await api.post('/me/two-step/disable', { code });
        return { disabled: true };
    }
    return { error: 'Action inconnue.' };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    throw e;
  }
}

/** Sécurité du compte connecté : connexion en deux étapes. */
export default function Security({ loaderData: status }: Route.ComponentProps) {
  const { data } = useFetcher<SecurityResult>({ key: 'two-step-codes' });
  return (
    <>
      <PageHeader kicker="Mon compte" title="Sécurité" />
      <div className="flex max-w-2xl flex-col gap-5">
        {data && 'disabled' in data && !status.enabled && (
          <Notice>La deuxième étape est désactivée.</Notice>
        )}
        {data && 'codes' in data && status.enabled && <RecoveryCodes codes={data.codes} />}
        {status.enabled ? (
          <ActivePanel status={status} />
        ) : (
          <SetupPanel hasPassword={status.hasPassword} />
        )}
      </div>
    </>
  );
}
