/** Jetons Classical pour React Native (équivalent de tokens.css). Le filet est un noir à 16 %. */
export const colors = {
  bg: '#f3f2f2',
  surface: '#eae9e9',
  text: '#201f1d',
  accent: '#b68235',
  divider: 'rgba(32,31,29,0.16)',
  neutral: {
    100: '#f8f4f4',
    200: '#eae7e7',
    300: '#d7d3d3',
    400: '#bab6b6',
    500: '#9b9797',
    600: '#7d7979',
    700: '#605d5d',
    800: '#444141',
    900: '#2d2b2b',
  },
  accentRamp: {
    100: '#fff3e4',
    200: '#ffe3bf',
    300: '#facb8d',
    400: '#e1ad66',
    500: '#c28d41',
    600: '#a06f24',
    700: '#7d5411',
    800: '#5a3b0a',
    900: '#3a270d',
  },
} as const;

/** Couleur d'accent et ses nuances : même clarté que le doré à chaque niveau, pour garder les contrastes. */
export interface AccentPalette {
  accent: string;
  ramp: Record<100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900, string>;
}
/** Couleurs qu'une école peut choisir à la place du doré de Scovia (page « Identité de l'école »). */
export const accentPalettes = {
  dore: { accent: colors.accent, ramp: colors.accentRamp },
  bleu: {
    accent: '#4d8fe1',
    ramp: {
      100: '#eff6fe',
      200: '#dae9fe',
      300: '#b8d7ff',
      400: '#86bbff',
      500: '#589aed',
      600: '#3d7bc8',
      700: '#295e9e',
      800: '#1b4372',
      900: '#152c49',
    },
  },
  vert: {
    accent: '#49a26d',
    ramp: {
      100: '#e9faee',
      200: '#caf4d7',
      300: '#9ee8b7',
      400: '#79cd98',
      500: '#55ae78',
      600: '#388d5c',
      700: '#236e44',
      800: '#174e2f',
      900: '#143320',
    },
  },
  bordeaux: {
    accent: '#d56572',
    ramp: {
      100: '#fef1f2',
      200: '#fedfe0',
      300: '#fec2c5',
      400: '#ff949d',
      500: '#e1707c',
      600: '#bc5460',
      700: '#943c48',
      800: '#6b2a32',
      900: '#441d21',
    },
  },
  violet: {
    accent: '#a176cf',
    ramp: {
      100: '#f7f2fe',
      200: '#eee1ff',
      300: '#e0c7ff',
      400: '#cba2fa',
      500: '#ac81db',
      600: '#8c64b7',
      700: '#6d4b90',
      800: '#4d3468',
      900: '#322342',
    },
  },
  turquoise: {
    accent: '#09a1a7',
    ramp: {
      100: '#e4fafb',
      200: '#bcf4f7',
      300: '#82e7ed',
      400: '#52ccd3',
      500: '#16adb4',
      600: '#048b91',
      700: '#046b6f',
      800: '#004c50',
      900: '#013235',
    },
  },
} as const satisfies Record<string, AccentPalette>;

export const radius = { sm: 2, md: 4, lg: 7 } as const;

export const fonts = {
  heading: 'CormorantGaramond_400Regular',
  headingItalic: 'CormorantGaramond_400Regular_Italic',
  headingSemi: 'CormorantGaramond_600SemiBold',
  body: 'Lora_400Regular',
  bodyItalic: 'Lora_400Regular_Italic',
  bodySemi: 'Lora_600SemiBold',
} as const;

export type Colors = typeof colors;
