/* Pays couverts par la plateforme : indicatif téléphonique, nom affiché et
 * régions de niveau 1 (provinces au Gabon, préfectures en Centrafrique) —
 * utilisés pour la normalisation des numéros et les indicateurs par région. */

export const PROVINCE_NAMES = [
  'Estuaire',
  'Haut-Ogooué',
  'Ogooué-Maritime',
  'Woleu-Ntem',
  'Ngounié',
  'Moyen-Ogooué',
  'Nyanga',
  'Ogooué-Ivindo',
  'Ogooué-Lolo',
] as const;

const PREFECTURES_CF = [
  'Bangui',
  'Bamingui-Bangoran',
  'Basse-Kotto',
  'Haute-Kotto',
  'Haut-Mbomou',
  'Kémo',
  'Lobaye',
  'Mambéré-Kadéï',
  'Mbomou',
  'Nana-Grébizi',
  'Nana-Mambéré',
  "Ombella-M'Poko",
  'Ouaka',
  'Ouham',
  'Ouham-Pendé',
  'Sangha-Mbaéré',
  'Vakaga',
] as const;

export const COUNTRIES = [
  { code: 'GA', name: 'Gabon', dialCode: '241', regions: PROVINCE_NAMES },
  { code: 'CF', name: 'République centrafricaine', dialCode: '236', regions: PREFECTURES_CF },
] as const;

export type CountryCode = (typeof COUNTRIES)[number]['code'];

export const DEFAULT_COUNTRY: CountryCode = 'GA';

export const countryByCode = (code: string) =>
  COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];
