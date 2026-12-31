import { accentPalettes } from '@sge/design-tokens';
import type { BrandPalette } from '@sge/shared';

/** Remplace la couleur d'accent dans la zone qui porte ce style : tous les composants la lisent dans ces variables. */
export function brandStyle(palette: BrandPalette): React.CSSProperties | undefined {
  if (palette === 'dore') return undefined;
  const { accent, ramp } = accentPalettes[palette];
  return Object.fromEntries([
    ['--color-accent', accent],
    ...Object.entries(ramp).map(([step, color]) => [`--color-accent-${step}`, color]),
  ]) as React.CSSProperties;
}
