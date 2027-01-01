import { BRAND_IMAGES, suggestedSlug, type BrandImage, type SchoolBranding } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { BrandingForm } from '~/components/branding/BrandingForm';
import { ActionNotice } from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/branding';

const TEXTS = [
  'officialName',
  'address',
  'city',
  'phone',
  'email',
  'website',
  'taxId',
  'signatoryName',
  'signatoryTitle',
  'footer',
  'palette',
  'slug',
] as const;

/** Identité de l'école : logo, couleur, coordonnées, signature et page de connexion à son nom. */
export async function loader({ request, url }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  return {
    branding: await api.get<SchoolBranding>('/school/branding'),
    origin: process.env.WEB_URL ?? url.origin,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const fd = await request.formData();
  return run(async () => {
    const images: Partial<Record<BrandImage, string | null>> = {};
    for (const image of BRAND_IMAGES)
      images[image] =
        (await api.uploadIfAny(fd, image, 'branding')) ?? (str(fd, `${image}Kept`) || null);
    await api.put('/school/branding', {
      ...Object.fromEntries(TEXTS.map((name) => [name, str(fd, name)])),
      ...images,
    });
  }, 'Identité enregistrée.');
}

export default function Branding({ loaderData: d, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  const { logo, banner, signature } = d.branding;
  return (
    <>
      <PageHeader kicker={`Établissement · ${school}`} title="Identité de l’école" />
      <ActionNotice result={actionData ?? undefined} />
      <BrandingForm
        // Une image enregistrée remplace le champ de choix par son aperçu.
        key={[logo, banner, signature].join()}
        branding={d.branding}
        schoolName={school}
        slug={suggestedSlug(school)}
        origin={d.origin}
      />
    </>
  );
}
