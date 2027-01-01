import { accentPalettes } from '@sge/design-tokens';
import { BRAND_PALETTES, type BrandPalette } from '@sge/shared';

/** Choix de la couleur de l'école parmi des nuances lisibles à l'écran et à l'impression. */
export function PalettePicker({
  value,
  onChange,
}: {
  value: BrandPalette;
  onChange: (palette: BrandPalette) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[12.5px] text-neutral-700">Couleur</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.keys(BRAND_PALETTES) as BrandPalette[]).map((palette) => (
          <label
            key={palette}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border border-divider px-3 text-[14px] has-[:checked]:border-accent has-[:checked]:bg-accent-100 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
          >
            <input
              type="radio"
              name="palette"
              value={palette}
              checked={value === palette}
              onChange={() => onChange(palette)}
              className="sr-only"
            />
            <span
              aria-hidden
              className="h-5 w-5 shrink-0 rounded-sm"
              style={{ background: accentPalettes[palette].ramp[600] }}
            />
            {BRAND_PALETTES[palette]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
