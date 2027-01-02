/** Photo ronde, ou initiales sans photo. Décoratif : le nom de la personne figure toujours à côté. */
export function Avatar({
  initials,
  size = 34,
  src,
}: {
  initials: string;
  size?: number;
  src?: string;
}) {
  if (src)
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        style={{ width: size, height: size }}
        className="flex-none rounded-full border border-divider object-cover"
      />
    );
  return (
    <div
      aria-hidden
      style={{ width: size, height: size }}
      className="grid flex-none place-items-center rounded-full bg-accent-200 text-[12px] font-semibold text-accent-800"
    >
      {initials}
    </div>
  );
}
