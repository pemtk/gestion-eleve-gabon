/* Pays couverts par la plateforme — CEMAC francophone : indicatif téléphonique,
 * drapeau (emoji), exemple de saisie nationale (placeholder) et régions de
 * niveau 1 — utilisés pour la normalisation des numéros et les indicateurs par région. */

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

const REGIONS_CM = [
  'Adamaoua',
  'Centre',
  'Est',
  'Extrême-Nord',
  'Littoral',
  'Nord',
  'Nord-Ouest',
  'Ouest',
  'Sud',
  'Sud-Ouest',
] as const;

const DEPARTEMENTS_CG = [
  'Bouenza',
  'Brazzaville',
  'Cuvette',
  'Cuvette-Ouest',
  'Kouilou',
  'Lékoumou',
  'Likouala',
  'Niari',
  'Plateaux',
  'Pointe-Noire',
  'Pool',
  'Sangha',
] as const;

const PROVINCES_TD = [
  "N'Djaména",
  'Barh el Gazel',
  'Batha',
  'Borkou',
  'Chari-Baguirmi',
  'Ennedi Est',
  'Ennedi Ouest',
  'Guéra',
  'Hadjer-Lamis',
  'Kanem',
  'Lac',
  'Logone Occidental',
  'Logone Oriental',
  'Mandoul',
  'Mayo-Kebbi Est',
  'Mayo-Kebbi Ouest',
  'Moyen-Chari',
  'Ouaddaï',
  'Salamat',
  'Sila',
  'Tandjilé',
  'Tibesti',
  'Wadi Fira',
] as const;

const PROVINCES_GQ = [
  'Annobón',
  'Bioko Norte',
  'Bioko Sur',
  'Centro Sur',
  'Djibloho',
  'Kié-Ntem',
  'Litoral',
  'Wele-Nzas',
] as const;

export const COUNTRIES = [
  {
    code: 'GA',
    name: 'Gabon',
    flag: '🇬🇦',
    dialCode: '241',
    example: '07 00 00 00',
    regions: PROVINCE_NAMES,
  },
  {
    code: 'CF',
    name: 'République centrafricaine',
    flag: '🇨🇫',
    dialCode: '236',
    example: '70 00 00 00',
    regions: PREFECTURES_CF,
  },
  {
    code: 'CM',
    name: 'Cameroun',
    flag: '🇨🇲',
    dialCode: '237',
    example: '6 90 00 00 00',
    regions: REGIONS_CM,
  },
  {
    code: 'CG',
    name: 'Congo',
    flag: '🇨🇬',
    dialCode: '242',
    example: '06 000 00 00',
    regions: DEPARTEMENTS_CG,
  },
  {
    code: 'TD',
    name: 'Tchad',
    flag: '🇹🇩',
    dialCode: '235',
    example: '66 00 00 00',
    regions: PROVINCES_TD,
  },
  {
    code: 'GQ',
    name: 'Guinée équatoriale',
    flag: '🇬🇶',
    dialCode: '240',
    example: '222 00 00 00',
    regions: PROVINCES_GQ,
  },
] as const;

export type CountryCode = (typeof COUNTRIES)[number]['code'];

export const DEFAULT_COUNTRY: CountryCode = 'GA';

/** Premier pays d'ouverture : proposé d'office dans les champs « pays » et « numéro de téléphone » ; l'utilisateur peut en choisir un autre. */
export const LAUNCH_COUNTRY: CountryCode = 'CF';

export const countryByCode = (code: string) =>
  COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];

/** Pays d'un numéro international (« +236… » → CF) ; undefined si indicatif inconnu. */
export const countryOfPhone = (phone: string) =>
  COUNTRIES.find((c) => phone.startsWith(`+${c.dialCode}`));

/** Sentinelle du formulaire d'invitation : un partenaire voit toutes les régions de son pays (stocké `provinces = null`). */
export const ALL_REGIONS = 'Toutes les provinces';
