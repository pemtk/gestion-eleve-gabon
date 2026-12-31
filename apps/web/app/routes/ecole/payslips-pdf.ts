import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/payslips-pdf';

/** Ressource : bulletins en PDF, un seul (`?bulletin=`) ou toute une paie (`?paie=`). */
export async function loader({ request }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  const period = params.get('paie');
  const slip = params.get('bulletin');
  const api = await spaceApi(request, 'ecole');
  const res = await api.raw(
    period
      ? `/school/payroll-periods/${encodeURIComponent(period)}/pdf`
      : `/school/payslips/${encodeURIComponent(slip ?? '')}/pdf`,
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Response(body?.message ?? 'Bulletin indisponible.', { status: res.status });
  }
  return new Response(res.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${period ? 'bulletins' : 'bulletin'}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
