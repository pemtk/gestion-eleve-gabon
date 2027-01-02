import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/report-cards-pdf';

/** Ressource : bulletins scolaires en PDF, toute une classe ou un seul élève (`&eleve=`). */
export async function loader({ request }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  const query = new URLSearchParams({
    classId: params.get('classe') ?? '',
    year: params.get('annee') ?? '',
    trimester: params.get('trimestre') ?? '',
  });
  const student = params.get('eleve');
  if (student) query.set('studentId', student);
  const res = await (await spaceApi(request, 'ecole')).raw(`/school/report-cards/pdf?${query}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Response(body?.message ?? 'Bulletin indisponible.', { status: res.status });
  }
  return new Response(res.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${student ? 'bulletin' : 'bulletins'}-scolaire${student ? '' : 's'}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
