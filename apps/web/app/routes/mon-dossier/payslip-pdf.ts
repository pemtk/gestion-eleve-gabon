import { redirect } from 'react-router';
import { WEB_SPACE_OF } from '@sge/shared';
import { spaceApi } from '~/lib/api.server';
import { getSession } from '~/lib/session.server';
import type { Route } from './+types/payslip-pdf';

/** Ressource : un de ses bulletins en PDF, depuis l'espace où la personne est connectée. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const user = (await getSession(request)).get('user');
  const space = user && WEB_SPACE_OF[user.role];
  if (!space) throw redirect('/login');
  const api = await spaceApi(request, space);
  const res = await api.raw(`/me/staff/payslips/${encodeURIComponent(params.slipId)}/pdf`);
  if (!res.ok) throw new Response('Bulletin introuvable.', { status: 404 });
  return new Response(res.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="bulletin.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
