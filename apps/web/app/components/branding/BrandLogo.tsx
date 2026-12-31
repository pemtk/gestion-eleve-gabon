/** Logo de l'école s'il est réglé, sinon celui de Scovia. */
export function BrandLogo({
  school,
  className,
}: {
  school?: { name: string; src: string } | null;
  /** Hauteur du logo ; la largeur suit. */
  className: string;
}) {
  return (
    <img
      src={school?.src ?? '/logo.svg'}
      alt={school?.name ?? 'Scovia'}
      className={`w-auto max-w-full object-contain object-left ${className}`}
    />
  );
}
