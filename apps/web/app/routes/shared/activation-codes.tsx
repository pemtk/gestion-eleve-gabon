import { Form } from 'react-router';
import type { ActivationAccount, ActivationCode } from '@sge/shared';
import { AccountCodeRow } from '~/components/activation/AccountCodeRow';
import { EmptyState, PageHeader } from '~/components/blocks';
import { Button, Input, Section } from '~/components/ui';
import { ApiError, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/activation-codes';

const spaceOf = (url: URL) => (url.pathname.startsWith('/admin') ? 'admin' : 'ecole');

export async function loader({ request, url }: Route.LoaderArgs) {
  const api = await spaceApi(request, spaceOf(url));
  const search = url.searchParams.get('q')?.trim() ?? '';
  const accounts = await api.get<ActivationAccount[]>(
    `/activation-codes?q=${encodeURIComponent(search)}`,
  );
  return { search, accounts };
}

export async function action({
  request,
  url,
}: Route.ActionArgs): Promise<ActivationCode | { error: string }> {
  const api = await spaceApi(request, spaceOf(url));
  const id = str(await request.formData(), 'id');
  try {
    return await api.post<ActivationCode>(`/activation-codes/${encodeURIComponent(id)}`);
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    throw e;
  }
}

/** Serveur sans SMS : la direction ou l'administrateur remet lui-même le code de premier accès ou de mot de passe oublié. */
export default function ActivationCodes({ loaderData: d }: Route.ComponentProps) {
  return (
    <>
      <PageHeader kicker="Codes d’activation" title="Donner un code d’accès" />
      <p className="max-w-2xl text-[14px] text-neutral-700">
        Ce serveur n’envoie pas de SMS. Pour un premier accès ou un mot de passe oublié, créez un
        code et remettez-le à la personne. Elle ouvre la page de connexion, choisit « Code », saisit
        son numéro de téléphone puis ce code.
      </p>
      <Section title={d.search ? 'Comptes trouvés' : 'En attente de premier accès'}>
        <Form method="get" role="search" className="mb-2 flex flex-wrap gap-2">
          <Input
            name="q"
            type="search"
            defaultValue={d.search}
            aria-label="Nom ou téléphone"
            placeholder="Nom ou téléphone"
            className="min-w-[200px] flex-1 sm:max-w-sm"
          />
          <Button type="submit" variant="secondary" icon="search">
            Chercher
          </Button>
        </Form>
        {d.accounts.length ? (
          <ul>
            {d.accounts.map((account) => (
              <AccountCodeRow key={account.id} account={account} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="users"
            title={d.search ? 'Aucun compte trouvé' : 'Tout le monde a activé son compte'}
            text={
              d.search
                ? undefined
                : 'Cherchez une personne pour lui donner un code si elle a oublié son mot de passe.'
            }
          />
        )}
      </Section>
    </>
  );
}
