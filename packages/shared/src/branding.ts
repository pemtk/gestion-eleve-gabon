import { z } from 'zod';
import { isPhoneValid } from './validation.js';

/** Identité d'une école : ce qui remplace celle de Scovia à l'écran, à la connexion et sur les documents. */

/** Couleurs proposées ; leurs nuances sont dans `@sge/design-tokens` (`accentPalettes`). */
export const BRAND_PALETTES = {
  dore: 'Doré',
  bleu: 'Bleu',
  vert: 'Vert',
  bordeaux: 'Bordeaux',
  violet: 'Violet',
  turquoise: 'Turquoise',
} as const;
export type BrandPalette = keyof typeof BRAND_PALETTES;
const PALETTE_KEYS = Object.keys(BRAND_PALETTES) as [BrandPalette, ...BrandPalette[]];

/** Images de l'identité : logo et bannière se voient, la signature ne sert que sur les bulletins. */
export const BRAND_IMAGES = ['logo', 'banner', 'signature'] as const;
export type BrandImage = (typeof BRAND_IMAGES)[number];

const text = (max: number) => z.string().trim().max(max).default('');
const fileId = z.string().trim().min(1).nullable().default(null);

export const brandingSchema = z.object({
  /** Nom écrit sur les documents ; vide = nom de l'établissement dans Scovia. */
  officialName: text(150),
  address: text(200),
  city: text(100),
  phone: text(30).refine((phone) => !phone || isPhoneValid(phone), {
    message: 'Numéro de téléphone invalide',
  }),
  email: z.email('Adresse e-mail invalide.').or(z.literal('')).default(''),
  website: text(120),
  /** Numéro fiscal ou d'agrément, recopié tel quel. */
  taxId: text(80),
  signatoryName: text(120),
  signatoryTitle: text(120),
  /** Mention en bas des documents. */
  footer: text(200),
  palette: z.enum(PALETTE_KEYS).default('dore'),
  /** Fin de l'adresse de connexion de l'école (« /connexion/lycee-leon-mba ») ; vide = pas de page à son nom. */
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^([a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9]))?$/,
      'Adresse de connexion : 3 à 40 lettres sans accent, chiffres ou tirets.',
    )
    .default(''),
  logo: fileId,
  banner: fileId,
  signature: fileId,
});
export type SchoolBranding = z.infer<typeof brandingSchema>;

/** Identité montrée à la personne connectée. `logo` est l'identifiant du fichier. */
export interface AppBranding {
  name: string;
  palette: BrandPalette;
  logo: string | null;
}
/** Identité montrée avant la connexion, à l'adresse propre à l'école. Les images portent leur version, pas leur adresse. */
export interface PublicBranding extends AppBranding {
  slug: string;
  banner: string | null;
}

/** « Lycée Léon Mba » → « lycee-leon-mba » : adresse de connexion proposée. */
export const suggestedSlug = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');
