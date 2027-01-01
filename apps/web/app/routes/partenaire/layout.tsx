import type { LicenseNoticeView, NavItem } from '@sge/shared';
import { LicenseBanner } from '~/components/licensing/LicenseBanner';
import { Shell } from '~/components/shell';
import { spaceApi } from '~/lib/api.server';
import type { Route } from './+types/layout';

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'partenaire');
  // Menu et pastilles viennent de l'API (compteurs réels, jamais de valeurs figées).
  const [nav, license] = await Promise.all([
    api.get<NavItem[]>('/nav'),
    api.get<LicenseNoticeView>('/license/notice'),
  ]);
  return { user: api.user, nav, license };
}

export default function Layout({ loaderData: d }: Route.ComponentProps) {
  return (
    <Shell
      space="partenaire"
      user={d.user}
      nav={d.nav}
      banner={<LicenseBanner notice={d.license} />}
    />
  );
}
