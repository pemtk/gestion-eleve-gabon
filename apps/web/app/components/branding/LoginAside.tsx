import type { PublicBranding } from '@sge/shared';
import { Kicker } from '~/components/ui';
import { BrandLogo } from './BrandLogo';

/** Logo de l'école sur sa page de connexion (adresse publique, sans session). */
export const publicLogo = (brand: PublicBranding | null) =>
  brand?.logo
    ? { name: brand.name, src: `/marque/${brand.slug}/logo?v=${encodeURIComponent(brand.logo)}` }
    : null;

/** Volet gauche de la connexion : l'école et sa bannière, ou la présentation de Scovia. */
export function LoginAside({ brand }: { brand: PublicBranding | null }) {
  return (
    <div className="hidden flex-col justify-between gap-8 border-r border-divider bg-neutral-100 p-12 lg:flex">
      <BrandLogo school={publicLogo(brand)} className="h-[72px] self-start" />
      {brand ? (
        <div>
          <Kicker>Espace de l’établissement</Kicker>
          <h1 className="mt-3 text-[56px] leading-[1.04] font-normal">{brand.name}</h1>
          {brand.banner && (
            <img
              src={`/marque/${brand.slug}/banner?v=${encodeURIComponent(brand.banner)}`}
              alt=""
              className="mt-6 max-h-[42vh] w-full rounded-lg object-cover"
            />
          )}
        </div>
      ) : (
        <div>
          <Kicker>Plateforme multiprofil · Afrique centrale</Kicker>
          <h1 className="mt-3 text-[64px] leading-[1.02] font-normal">
            Piloter l’école,
            <br />
            <span className="italic">sans papier.</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-neutral-700">
            Enseignants, établissements, agents, partenaires et équipe plateforme suivent
            l’engagement des élèves, les absences et les résultats au même endroit.
          </p>
        </div>
      )}
      <p className="text-[12px] text-neutral-600">
        Les élèves et les parents utilisent l’application mobile.
        {brand && ' Propulsé par Scovia.'}
      </p>
    </div>
  );
}
