import { accentPalettes, type AccentPalette } from '@sge/design-tokens';

/** Identité dessinée sur un document PDF : en-tête, couleur, signature et mention de bas de page. */
export interface DocumentBrand {
  name: string;
  /** Adresse, contact et numéro fiscal, une ligne chacun ; seules les lignes renseignées. */
  lines: string[];
  palette: AccentPalette;
  logo: Buffer | null;
  signature: Buffer | null;
  signatory: string;
  signatoryTitle: string;
  footer: string;
}

/** École qui n'a rien personnalisé : son nom et le doré de Scovia. */
export const plainBrand = (name: string): DocumentBrand => ({
  name,
  lines: [],
  palette: accentPalettes.dore,
  logo: null,
  signature: null,
  signatory: '',
  signatoryTitle: '',
  footer: '',
});
