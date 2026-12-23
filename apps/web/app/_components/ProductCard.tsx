import { ProductImage } from "@/_components/ProductImage";
import Link from "next/link";
import { formatCurrency } from "@onwei/core";
import type { ProductListItem } from "@onwei/core";
import { ProductRating } from "./ProductRating";
import { HighlightTags } from "./HighlightTags";
import { QuickAddButton } from "./commerce/QuickAddButton";
import { PickBadge } from "./PickBadge";

export function ProductCard({
  product,
  eager = false,
  fluid = false,
}: {
  product: ProductListItem;
  /** Fill a grid cell instead of the fixed card width (search results). */
  fluid?: boolean;
  // Pass true only from a caller that's actually inside a horizontally-
  // scrolling row (ScrollCarousel, or a manual overflow-x-auto row that's
  // genuinely scrolling at the current breakpoint), next/image's default
  // lazy loading uses an IntersectionObserver against the browser viewport,
  // which never fires for a card positioned off-screen to the right, so it
  // stays blank until scrolled into view. Defaulting to eager everywhere
  // (the previous behavior) forced every product image sitewide to load
  // immediately regardless of position, including non-scrolling grids and
  // below-the-fold sections like RelatedProducts.
  eager?: boolean;
}) {
  const price = formatCurrency(
    product.priceRangeMinorUnits.min,
    "INR",
    "en-IN",
    {
      dropZeroPaise: true,
    },
  );
  // Today's price after offers, with the MRP struck through and the % off
  // when an offer applies (owner, 2026-12-10).
  const mrp = product.mrpMinorUnits ?? null;
  const percentOff =
    mrp && mrp > product.priceRangeMinorUnits.min
      ? Math.round(((mrp - product.priceRangeMinorUnits.min) / mrp) * 100)
      : 0;
  const tags = product.highlightTags.slice(0, 3);

  return (
    <div
      className={`flex flex-col items-start gap-3 desk:gap-6 ${fluid ? "w-full min-w-0" : "w-[14.375rem] max-w-[14.375rem] shrink-0 desk:w-[17.625rem] desk:max-w-[17.625rem]"}`}
    >
      <Link
        href={`/product/${product.slug}`}
        className="flex w-full flex-col items-start gap-3"
      >
        <div
          className={`relative w-full overflow-hidden rounded-[1.25rem] bg-[#f0e9da] desk:rounded-[1.875rem] ${fluid ? "aspect-[17.625/19.6875]" : "h-[16.0625rem] desk:h-[19.6875rem]"}`}
        >
          <ProductImage
            src={product.image?.url}
            alt={product.image?.altText ?? product.name}
            fill
            sizes="(min-width: 768px) 282px, 230px"
            loading={eager ? "eager" : "lazy"}
            className="object-contain p-6 desk:p-0"
          />
          <PickBadge label={product.badge} />
        </div>
        <div className="flex w-full flex-col items-start gap-2">
          {product.reviewSummary ? (
            <ProductRating summary={product.reviewSummary} />
          ) : null}
          <div className="flex w-full flex-col gap-0.5 font-display font-medium uppercase text-onwei-blue">
            {/* One line, cut with "…" when long (owner, 2026-12-10). The name shares its row only with the
                price; the MRP line sits on its own row so its width never squeezes the name (2026-12-23). */}
            <div className="flex w-full items-start justify-between gap-2">
              <p
                title={product.name}
                className="min-w-0 flex-1 truncate text-[1rem] leading-[1.15] desk:text-[1.25rem]"
              >
                {product.name}
              </p>
              <p className="shrink-0 text-[length:max(0.875rem,12px)] font-semibold">
                {price}
              </p>
            </div>
            {percentOff > 0 && mrp ? (
              <p className="self-end text-[length:max(0.6875rem,10px)] normal-case">
                <span className="text-onwei-blue/60 line-through">
                  {formatCurrency(mrp, "INR", "en-IN", {
                    dropZeroPaise: true,
                  })}
                </span>{" "}
                <span className="font-semibold">{percentOff}% off</span>
              </p>
            ) : null}
          </div>
          <HighlightTags tags={tags} />
        </div>
      </Link>
      <QuickAddButton
        productId={product.id}
        slug={product.slug}
        inStock={product.inStock}
        className="flex w-full items-center justify-center rounded-[1.875rem] bg-onwei-blue px-6 py-2.5 font-grotesk text-[length:max(0.75rem,11px)] uppercase leading-none text-onwei-beige desk:py-3 desk:text-label"
      />
    </div>
  );
}
