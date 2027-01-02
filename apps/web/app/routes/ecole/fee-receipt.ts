import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/fee-receipt';

/** Ressource : reçu d'un versement de scolarité, en PDF. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const res = await api.raw(`/school/fee-payments/${encodeURIComponent(params.paymentId)}/pdf`);
  if (!res.ok) throw new Response('Reçu introuvable.', { status: res.status });
  return new Response(res.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="recu.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
