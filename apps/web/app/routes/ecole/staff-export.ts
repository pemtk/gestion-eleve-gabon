import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/staff-export';

/** Ressource : liste du personnel en CSV, avec les filtres affichés à l'écran (sans rémunération). */
export async function loader({ request }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  if (params.get('status') === 'Parti') {
    params.delete('status');
    params.set('archived', 'true');
  }
  const api = await spaceApi(request, 'ecole');
  const csv = await api.get<string>(`/school/staff-export.csv?${params}`);
  return new Response(`\ufeff${csv}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="personnel.csv"',
      'Cache-Control': 'private, no-store',
    },
  });
}
