import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import type { BrandPalette, SchoolBranding } from '@sge/shared';
import { Button, Field, Input, LinkButton, Section } from '~/components/ui';
import { brandStyle } from '~/lib/brand';
import { BrandImageField } from './BrandImageField';
import { PalettePicker } from './PalettePicker';

const CONTACT = [
  ['address', 'Adresse', 200],
  ['city', 'Ville', 100],
  ['phone', 'Téléphone', 30],
  ['email', 'E-mail', 120],
  ['website', 'Site Internet', 120],
  ['taxId', 'Numéro fiscal ou d’agrément', 80],
] as const;

/** Réglage de l'identité de l'école : apparence, coordonnées, signature et page de connexion. */
export function BrandingForm({
  branding,
  schoolName,
  slug,
  origin,
}: {
  branding: SchoolBranding;
  schoolName: string;
  /** Adresse proposée tant que l'école n'en a pas choisi. */
  slug: string;
  origin: string;
}) {
  const [palette, setPalette] = useState<BrandPalette>(branding.palette);
  const busy = useNavigation().state !== 'idle';
  return (
    <Form
      method="post"
      encType="multipart/form-data"
      style={brandStyle(palette)}
      className="flex flex-col gap-5"
    >
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="Apparence">
          <div className="flex flex-col gap-4">
            <PalettePicker value={palette} onChange={setPalette} />
            <BrandImageField
              name="logo"
              label="Logo"
              hint="Dans le menu, à la connexion et sur les documents."
              current={branding.logo}
            />
          </div>
        </Section>
        <Section title="Page de connexion">
          <div className="flex flex-col gap-4">
            <Field
              label="Adresse de connexion de l’école"
              hint={
                branding.slug
                  ? `Vos équipes se connectent sur ${origin}/connexion/${branding.slug}`
                  : `Exemple : ${slug}. Vide, l’école n’a pas de page à son nom.`
              }
            >
              <Input
                name="slug"
                defaultValue={branding.slug}
                maxLength={40}
                autoCapitalize="none"
              />
            </Field>
            <BrandImageField
              name="banner"
              label="Bannière"
              hint="Photo de l’école, visible sur ordinateur à côté du formulaire."
              current={branding.banner}
            />
          </div>
        </Section>
        <Section title="Coordonnées sur les documents">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Nom officiel"
              hint={`Vide : « ${schoolName} ».`}
              className="sm:col-span-2"
            >
              <Input name="officialName" defaultValue={branding.officialName} maxLength={150} />
            </Field>
            {CONTACT.map(([name, label, max]) => (
              <Field key={name} label={label}>
                <Input name={name} defaultValue={branding[name]} maxLength={max} />
              </Field>
            ))}
          </div>
        </Section>
        <Section title="Signature et bas de page">
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nom du signataire">
                <Input name="signatoryName" defaultValue={branding.signatoryName} maxLength={120} />
              </Field>
              <Field label="Sa fonction">
                <Input
                  name="signatoryTitle"
                  defaultValue={branding.signatoryTitle}
                  placeholder="Ex. Proviseure"
                  maxLength={120}
                />
              </Field>
            </div>
            <BrandImageField
              name="signature"
              label="Signature"
              hint="Imprimée sur les bulletins de paie. Seule la direction peut l’ouvrir ici."
              current={branding.signature}
            />
            <Field label="Mention de bas de page">
              <Input name="footer" defaultValue={branding.footer} maxLength={200} />
            </Field>
          </div>
        </Section>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <LinkButton variant="secondary" icon="file-text" reloadDocument to="/ecole/exemple.pdf">
          Voir un bulletin d’exemple
        </LinkButton>
        <Button type="submit" icon="check" disabled={busy}>
          Enregistrer
        </Button>
      </div>
    </Form>
  );
}
