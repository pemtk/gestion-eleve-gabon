import { publicImage } from '~/lib/api.server';
import type { Route } from './+types/brand-image';

/** Ressource publique : logo ou bannière d'une école, pour sa page de connexion. */
export async function loader({ params }: Route.LoaderArgs) {
  const res = await publicImage(params.slug, params.image);
  if (!res.ok) throw new Response('Image introuvable.', { status: 404 });
  return new Response(res.body, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
