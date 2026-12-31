import type { AppBranding, LicenseNoticeView, NavItem } from '@sge/shared';
import { LicenseBanner } from '~/components/licensing/LicenseBanner';
import { Shell } from '~/components/shell';
import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/layout';

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'enseignant');
  const [nav, brand, license] = await Promise.all([
    api.get<NavItem[]>('/nav'),
    api.get<AppBranding>('/me/branding'),
    api.get<LicenseNoticeView>('/license/notice'),
  ]);
  return { user: api.user, nav, brand, license };
}

/** Espace enseignant : menu latéral et zone de contenu. */
export default function Layout({ loaderData }: Route.ComponentProps) {
  const { user, nav, brand, license } = loaderData;
  return (
    <Shell
      space="enseignant"
      user={user}
      nav={nav}
      brand={brand}
      banner={<LicenseBanner notice={license} />}
    />
  );
}
