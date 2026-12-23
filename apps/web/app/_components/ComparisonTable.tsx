import Image from "@/_components/ScaledImage";
import { formatCurrency } from "@onwei/core";
import type { ComparisonProduct } from "@onwei/core";
import { CtaLink } from "./CtaLink";
import { ScrollArrows } from "./ScrollArrows";

// Figma PDP (frame "PDP_draft 2", node 759:3121 "Table" / "pick what fits
// you") compares the current product against up to two others side by side.
// The third column in Figma was left as literal "Lorem ipsum" placeholders
//, real sibling products (from `listRelatedProducts`) fill that column
// here instead. Rows are the union of every product's spec labels, in the
// order the first product that has that label lists it, so a spec unique
// to one product still gets its own row rather than being dropped.
//
// Client mat sheet (2026-12-09): products with rows written for the table
// ("Find your wei") use those rows, with Price added first, and the page's
// own product is highlighted.
export function ComparisonTable({
  products,
  currentSlug,
  heading = "pick what fits you",
}: {
  products: ComparisonProduct[];
  /** Highlights this product's column. */
  currentSlug?: string;
  heading?: string;
}) {
  if (products.length < 2) return null;

  const written = products.every((p) => (p.compareRows?.length ?? 0) > 0);
  const rowsOf = (product: ComparisonProduct) =>
    written ? (product.compareRows ?? []) : product.specs;
  const price = (product: ComparisonProduct) =>
    formatCurrency(product.priceMinorUnits, "INR", "en-IN", {
      dropZeroPaise: true,
    });

  const rowLabels: string[] = written ? ["Price"] : [];
  for (const product of products) {
    for (const spec of rowsOf(product)) {
      if (!rowLabels.includes(spec.label)) rowLabels.push(spec.label);
    }
  }
  if (rowLabels.length === 0) return null;
  const valueOf = (product: ComparisonProduct, label: string) =>
    written && label === "Price"
      ? product.mrpMinorUnits
        ? `${price(product)} (MRP ${formatCurrency(product.mrpMinorUnits, "INR", "en-IN", { dropZeroPaise: true })})`
        : price(product)
      : rowsOf(product).find((spec) => spec.label === label)?.value;
  const isCurrent = (product: ComparisonProduct) =>
    product.slug === currentSlug;
  const money = (paise: number) =>
    formatCurrency(paise, "INR", "en-IN", { dropZeroPaise: true });

  // Owner, 2026-12-10: one scroll area for photos and rows so every column
  // stays with its product; on phones the feature names stay pinned on the
  // left while products slide under them. The page's own product is a tinted
  // column with a "You're viewing" badge (it was a thin ring that got cut).
  // Phones: the pinned name sits in a solid white strip that also covers
  // the screen's left margin, and its own background runs through the gap
  // to the first column (-mr-3 pulls that column back over the gap), so
  // nothing sliding underneath shows at its edges (owner, 2026-12-10).
  const PIN =
    "sticky left-0 z-10 -mr-3 shrink-0 bg-onwei-white pl-3 desk:static desk:mr-0 desk:bg-transparent desk:pl-0";
  // Desktop: 20.9375rem so three columns and their gaps fit the 83rem row
  // (22.4375rem overflowed by 1.5rem and the tinted column stuck out).
  const LABEL = "h-full w-[7.25rem] pr-3 desk:w-[20.9375rem] desk:pr-0";
  const COLUMN = "w-[10.5rem] shrink-0 desk:w-[19.1875rem]";
  const tint = (product: ComparisonProduct) =>
    isCurrent(product) ? "bg-onwei-purple/15" : "";

  return (
    <section className="flex flex-col items-center bg-onwei-white py-14 desk:px-14 desk:py-[4.5rem]">
      <div className="flex w-full max-w-[90rem] flex-col gap-6">
        <p className="px-3 font-display text-display-md font-bold uppercase leading-[0.9] text-onwei-blue desk:hidden">
          {heading}
        </p>

        {/* Columns snap to the pinned names (8rem = label + gap), so a
            column never rests half hidden under them. */}
        <div
          id="compare-row"
          className="no-scrollbar w-full snap-x snap-mandatory scroll-pl-[8rem] overflow-x-auto desk:snap-none desk:overflow-visible"
        >
          <div className="flex w-max flex-col pr-3 desk:w-full desk:pr-0">
            {/* Products */}
            <div className="flex gap-3 desk:gap-6">
              <div className={PIN}>
                <div className={`${LABEL} bg-onwei-white`}>
                  <p className="hidden font-display text-display-md font-bold uppercase leading-[0.9] text-onwei-blue desk:block desk:w-[18.6875rem]">
                    {heading}
                  </p>
                </div>
              </div>
              {products.map((product) => (
                <div
                  key={product.slug}
                  className={`flex ${COLUMN} snap-start flex-col gap-2 rounded-t-[1.25rem] p-2 desk:gap-3 desk:p-3 ${tint(product)}`}
                >
                  <div className="relative h-[11rem] w-full overflow-hidden rounded-[1rem] bg-[#f0e9da] desk:h-[20.2837rem] desk:rounded-[1.25rem]">
                    {product.imageUrl ? (
                      <Image
                        src={product.imageUrl}
                        alt={product.name}
                        fill
                        sizes="(min-width: 768px) 307px, 168px"
                        loading="eager"
                        className="object-contain mix-blend-multiply"
                      />
                    ) : null}
                    {isCurrent(product) ? (
                      <span className="absolute left-2 top-2 rounded-full bg-onwei-blue px-2.5 py-1 font-grotesk text-[length:max(0.625rem,9px)] uppercase tracking-[0.04em] text-onwei-beige">
                        You&apos;re viewing
                      </span>
                    ) : null}
                  </div>
                  <p
                    title={product.name}
                    className="truncate font-display text-[length:max(0.875rem,12px)] font-medium uppercase leading-[1.2] text-onwei-blue desk:text-[1.125rem]"
                  >
                    {product.name}
                  </p>
                  {/* Today's price with the MRP struck through and the % off,
                      as on the product cards (owner, 2026-12-23). */}
                  <p className="flex flex-wrap items-baseline gap-x-1.5 font-display text-[length:max(0.75rem,11px)] font-medium text-onwei-blue">
                    {money(product.priceMinorUnits)}
                    {product.mrpMinorUnits &&
                    product.mrpMinorUnits > product.priceMinorUnits ? (
                      <span className="text-[length:max(0.6875rem,10px)]">
                        <span className="text-onwei-blue/60 line-through">
                          {money(product.mrpMinorUnits)}
                        </span>{" "}
                        <span className="font-semibold">
                          {Math.round(
                            ((product.mrpMinorUnits - product.priceMinorUnits) /
                              product.mrpMinorUnits) *
                              100,
                          )}
                          % off
                        </span>
                      </span>
                    ) : null}
                  </p>
                  {isCurrent(product) ? null : (
                    <CtaLink
                      href={`/product/${product.slug}`}
                      className="w-full bg-onwei-blue !px-3 text-onwei-beige"
                    >
                      View
                    </CtaLink>
                  )}
                </div>
              ))}
            </div>

            {/* Features */}
            {rowLabels.map((label, rowIndex) => {
              const shaded = rowIndex % 2 === 0;
              const last = rowIndex === rowLabels.length - 1;
              return (
                <div
                  key={label}
                  className={`ml-3 flex items-stretch gap-3 desk:ml-0 desk:gap-6 ${shaded ? "rounded-[1.25rem] bg-onwei-green desk:rounded-[1.875rem]" : ""}`}
                >
                  <div className={`${PIN} -ml-3 desk:ml-0`}>
                    <div
                      className={`${LABEL} flex items-center py-3 pl-2 desk:justify-center desk:py-[1.125rem] desk:pl-0 ${shaded ? "rounded-l-[1.25rem] bg-onwei-green" : "bg-onwei-white"}`}
                    >
                      <p className="font-cta text-[length:max(0.6875rem,10px)] font-extrabold uppercase text-onwei-blue desk:w-[7.625rem] desk:text-[length:max(0.75rem,11px)]">
                        {label}
                      </p>
                    </div>
                  </div>
                  {products.map((product) => {
                    const value = valueOf(product, label);
                    return (
                      <p
                        key={product.slug}
                        className={`${COLUMN} flex items-center px-2 py-3 font-grotesk text-[length:max(0.8125rem,12px)] text-onwei-blue desk:px-3 desk:py-[1.125rem] desk:text-body ${tint(product)} ${isCurrent(product) ? "font-semibold" : ""} ${last && isCurrent(product) ? "rounded-b-[1.25rem]" : ""}`}
                      >
                        {value ?? "-"}
                      </p>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        <ScrollArrows targetId="compare-row" className="self-end px-3" />
      </div>
    </section>
  );
}
