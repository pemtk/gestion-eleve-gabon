import type { AppBranding, NavItem } from '@sge/shared';
import { Shell } from '~/components/shell';
import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/layout';

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'enseignant');
  const [nav, brand] = await Promise.all([
    api.get<NavItem[]>('/nav'),
    api.get<AppBranding>('/me/branding'),
  ]);
  return { user: api.user, nav, brand };
}

/** Espace enseignant : menu latéral et zone de contenu. */
export default function Layout({ loaderData }: Route.ComponentProps) {
  const { user, nav, brand } = loaderData;
  return <Shell space="enseignant" user={user} nav={nav} brand={brand} />;
}
