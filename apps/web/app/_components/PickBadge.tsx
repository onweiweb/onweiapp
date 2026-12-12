/**
 * The pill in the top-left corner of a picked product's photo ("Onwei
 * loves" by default; the words and the products are set in admin Products >
 * Order on the shop, owner 2026-12-12). Used on product cards and the
 * product page gallery.
 */
export function PickBadge({
  label,
  className = "",
}: {
  label: string | null | undefined;
  className?: string;
}) {
  if (!label) return null;
  return (
    <span
      className={`pointer-events-none absolute left-3 top-3 z-[1] rounded-full bg-onwei-blue px-2.5 py-1 font-grotesk text-[length:max(0.6875rem,10px)] uppercase leading-none tracking-[0.04em] text-onwei-green desk:left-4 desk:top-4 ${className}`}
    >
      {label}
    </span>
  );
}
