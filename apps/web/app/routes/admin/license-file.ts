import { suggestedSlug, type LicenseRegister } from '@sge/shared';
import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/license-file';

/** Ressource : fichier de licence à envoyer au client. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'admin');
  const { licenses } = await api.get<LicenseRegister>('/admin/licenses');
  const license = licenses.find(({ id }) => id === params.id);
  if (!license?.code) throw new Response('Licence introuvable.', { status: 404 });
  const name = `licence-${suggestedSlug(license.client) || 'scovia'}-${license.expiresAt}.txt`;
  return new Response(`${license.code}\n`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
