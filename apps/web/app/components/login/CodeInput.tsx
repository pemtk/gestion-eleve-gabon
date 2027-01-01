import { Input } from '~/components/ui';

/** Saisie d'un code à 6 chiffres, en grand, avec remplissage automatique par le téléphone. */
export function CodeInput(props: { name?: string; autoFocus?: boolean }) {
  return (
    <Input
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      pattern="\d{3} ?\d{3}"
      required
      className="tnum !min-h-13 text-center font-heading text-[28px] tracking-[.3em]"
      {...props}
    />
  );
}
