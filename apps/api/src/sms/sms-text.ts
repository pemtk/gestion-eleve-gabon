/** Un SMS porte 160 caractères de l'alphabet GSM ; au-delà, ou avec un seul caractère hors alphabet, il est facturé plusieurs fois. */
export const SMS_LENGTH = 160;

const REPLACEMENTS: Record<string, string> = {
  '’': "'",
  '‘': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '…': '...',
  œ: 'oe',
  Œ: 'OE',
};

/** Lettres accentuées présentes dans l'alphabet GSM de base : conservées telles quelles. */
const GSM_ACCENTS = 'éèàùìòÉÇÄÖÑÜäöñü';

/** Texte limité à l'alphabet GSM : « prêt » devient « pret », les guillemets français des guillemets droits. */
export const toSmsText = (text: string) =>
  text
    .normalize('NFC')
    .replace(/«\s*|\s*»/g, '"')
    .replace(/[^\n -~]/g, (char) => {
      if (GSM_ACCENTS.includes(char)) return char;
      if (/\s/.test(char)) return ' ';
      return (
        REPLACEMENTS[char] ?? char.normalize('NFD').replace(/[^\n -~]/g, '')
      );
    })
    .replace(/`/g, "'");
