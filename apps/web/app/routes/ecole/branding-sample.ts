import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/branding-sample';

/** Ressource : bulletin fictif aux couleurs de l'école. */
export async function loader({ request }: Route.LoaderArgs) {
  const res = await (await spaceApi(request, 'ecole')).raw('/school/branding/sample.pdf');
  if (!res.ok) throw new Response('Exemple indisponible.', { status: res.status });
  return new Response(res.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="bulletin-exemple.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
