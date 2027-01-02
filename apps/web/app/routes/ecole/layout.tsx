import {
  canOpenPage,
  type AppBranding,
  type LicenseNoticeView,
  type NavItem,
  type Plan,
  type SchoolAccess,
} from '@sge/shared';
import { LicenseBanner } from '~/components/licensing/LicenseBanner';
import { Shell } from '~/components/shell';
import { SuspendedBanner } from '~/components/blocks';
import { redirect, spaceApi } from '~/lib/api.server';
import type { Route } from './+types/layout';

export async function loader({ request, url }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  const [sub, profile, nav, access, brand, license] = await Promise.all([
    api.get<{ plan: Plan; suspended: boolean; features: { network: boolean } }>(
      '/school/subscription',
    ),
    api.get<{ name: string }>('/school/profile'),
    // Menu et pastilles viennent de l'API (compteurs de l'établissement connecté, jamais de valeurs figées).
    api.get<NavItem[]>('/nav'),
    api.get<SchoolAccess>('/school/access'),
    api.get<AppBranding>('/me/branding'),
    api.get<LicenseNoticeView>('/license/notice'),
  ]);
  // `url` est l'adresse de la page ; `request.url` peut finir par `.data` lors d'une navigation dans le navigateur.
  // Un accès limité qui ouvre une page réservée (l'accueil, un ancien lien) arrive sur sa première page.
  const page = url.pathname.split('/').slice(0, 3).join('/');
  if (!canOpenPage(access, page) && nav[0]) throw redirect(nav[0].to);
  return {
    schoolName: profile.name,
    user: api.user,
    nav,
    access,
    brand,
    license,
    // Une installation sous licence n'a pas de formule d'abonnement.
    showPlan: access.full && nav.some((item) => item.to === '/ecole/abonnement'),
    plan: sub.plan,
    suspended: sub.suspended,
    lockedNav: sub.features.network ? [] : ['Vue réseau'],
  };
}

export default function EcoleLayout({ loaderData: d }: Route.ComponentProps) {
  return (
    <Shell
      space="ecole"
      user={d.user}
      nav={d.nav}
      brand={d.brand}
      banner={d.suspended ? <SuspendedBanner /> : <LicenseBanner notice={d.license} />}
      school={{
        name: d.schoolName,
        group: d.plan,
        plan: d.plan,
        suspended: d.suspended,
        lockedNav: d.lockedNav,
        showPlan: d.showPlan,
      }}
    />
  );
}
