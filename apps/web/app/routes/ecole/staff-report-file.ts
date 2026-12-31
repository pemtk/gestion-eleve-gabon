import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/staff-report-file';

/** Ressource : un rapport du personnel en fichier, avec les filtres affichés à l'écran. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const [kind, format] = [params.kind, params.format].map(encodeURIComponent);
  const { search } = new URL(request.url);
  const res = await api.raw(`/school/staff-reports/${kind}/${format}${search}`);
  if (!res.ok) throw new Response('Rapport indisponible.', { status: res.status });
  return new Response(res.body, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="rapport-${kind}.${format}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
