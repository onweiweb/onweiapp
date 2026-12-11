"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { defaultPreorderNote } from "@onwei/core/product-page";
import { track } from "../../lib/analytics/track";
import { useProductVariant } from "./ProductVariantContext";
import { useCart } from "./commerce/CartProvider";
import { rupees } from "../../lib/messages/commerce";
import {
  buyModeFor,
  usePreorderStatus,
  waitingCopy,
} from "./preorder/usePreorderStatus";

// Figma 759:3069 / 759:3078: 30px pills, 48px side padding, the picked one
// filled green and semibold, the rest medium weight. Size pills share the
// row equally (flex-1), colour pills keep their own width.
function chipClassName(active: boolean, fill = false) {
  return `flex h-[1.875rem] items-center justify-center rounded-[1.875rem] border border-onwei-blue px-12 font-display text-[length:max(0.875rem,11px)] uppercase text-onwei-blue ${
    active ? "bg-onwei-green font-semibold" : "bg-transparent font-medium"
  } ${fill ? "min-w-0 flex-1 px-2 desk:px-12" : ""}`;
}

export function ProductVariantPicker({
  slug,
  onAdded,
  productId,
  full = false,
  preorderNote,
  warrantyText,
  freeShippingOver,
}: {
  /** Paise, from the shop settings (the bag's own value loads later). */
  freeShippingOver?: number;
  /** Product page: a second "pre-order now" / "buy now" button that adds
   * and goes to checkout, plus the warranty and pre-order lines. */
  full?: boolean;
  /** This product's own pre-order line; blank uses the standard one. */
  preorderNote?: string | null;
  warrantyText?: string | null;
  /** Set to show "pre-order now" while this product is on pre-order. */
  productId?: string;
  /** Product slug for analytics when the picker isn't on the product page. */
  slug?: string;
  /** Called after a successful add (the card's quick picker closes itself). */
  onAdded?: () => void;
} = {}) {
  const {
    colors,
    sizes,
    selectedColor,
    selectedSize,
    setSelectedColor,
    setSelectedSize,
    selectedVariant,
  } = useProductVariant();
  const { add, busy, freeShippingThreshold: bagThreshold } = useCart();
  // Which button was pressed, so only that one says "adding...".
  const [pressed, setPressed] = useState<"cart" | "now" | null>(null);
  const freeShippingThreshold = freeShippingOver ?? bagThreshold;
  const preorder = usePreorderStatus();
  const mode = buyModeFor(preorder, productId);
  const preordering = mode === "PREORDER";
  // Pre-order mode: anything that can't be pre-ordered waits.
  const waiting =
    mode === "SOON" || mode === "CLOSED" || mode === "LAUNCH"
      ? waitingCopy(mode, preorder?.opensAt ?? null)
      : null;

  // Report a pick, not the default shown on load.
  const pathname = usePathname();
  const router = useRouter();
  const productSlug = slug ?? pathname.split("/").pop() ?? "";
  const lastVariantId = useRef(selectedVariant.id);
  useEffect(() => {
    if (lastVariantId.current === selectedVariant.id) return;
    lastVariantId.current = selectedVariant.id;
    track("variant_selected", {
      product_slug: productSlug,
      variant_id: selectedVariant.id,
    });
  }, [selectedVariant.id, productSlug]);

  return (
    <div className="flex w-full flex-col items-start gap-3">
      {colors.length > 0 ? (
        <div className="flex w-full flex-col items-start gap-1.5">
          <p className="font-display text-[length:max(0.875rem,11px)] font-medium capitalize text-onwei-blue">
            Color:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {colors.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setSelectedColor(color)}
                className={chipClassName(color === selectedColor)}
              >
                {color}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {sizes.length > 0 ? (
        <div className="flex w-full flex-col items-start gap-1.5">
          <p className="font-display text-[length:max(0.875rem,11px)] font-medium capitalize text-onwei-blue">
            Size:
          </p>
          <div className="flex w-full items-center gap-2">
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setSelectedSize(size)}
                className={chipClassName(size === selectedSize, true)}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex w-full flex-col items-center gap-3 pt-3">
        {(() => {
          const canBuy =
            selectedVariant.inStock &&
            !busy &&
            (mode === "SHOP" || mode === "PREORDER");
          const buy = (thenCheckout: boolean) => {
            track(preordering ? "preorder_clicked" : "add_to_cart", {
              product_slug: productSlug,
              variant_id: selectedVariant.id,
            });
            setPressed(thenCheckout ? "now" : "cart");
            void add(selectedVariant.id, 1).then((ok) => {
              setPressed(null);
              if (!ok) return;
              onAdded?.();
              if (thenCheckout) router.push("/checkout");
            });
          };
          const label = waiting
            ? waiting.button
            : selectedVariant.inStock
              ? pressed === "cart"
                ? "adding..."
                : full || !preordering
                  ? "add to cart"
                  : "pre-order now"
              : "sold out";
          const base =
            "flex w-full items-center justify-center rounded-[1.875rem] px-6 py-3 font-grotesk text-label uppercase leading-none disabled:cursor-not-allowed disabled:opacity-60";
          return (
            <div className="flex w-full flex-col gap-2 desk:flex-row">
              <button
                type="button"
                disabled={!canBuy}
                onClick={() => buy(false)}
                className={`${base} ${
                  full
                    ? "border border-onwei-blue bg-transparent text-onwei-blue"
                    : "bg-onwei-blue text-onwei-beige"
                }`}
              >
                {label}
              </button>
              {full && !waiting && selectedVariant.inStock ? (
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => buy(true)}
                  className={`${base} bg-onwei-blue text-onwei-beige`}
                >
                  {pressed === "now"
                    ? "adding..."
                    : preordering
                      ? "pre-order now"
                      : "buy now"}
                </button>
              ) : null}
            </div>
          );
        })()}
        {full && warrantyText ? (
          <p className="w-full font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue">
            {warrantyText}{" "}
            <Link href="/warranty" className="underline underline-offset-2">
              See what&apos;s covered
            </Link>
          </p>
        ) : null}
        {full && preordering && selectedVariant.inStock ? (
          <p className="w-full rounded-[1rem] bg-onwei-green/60 px-4 py-3 font-grotesk text-[length:max(0.8125rem,11px)] leading-[1.5] text-onwei-blue">
            {preorderNote?.trim() ||
              defaultPreorderNote(
                preorder?.expectedShipDate
                  ? new Date(preorder.expectedShipDate)
                  : null,
              )}
          </p>
        ) : null}
        <p className="font-display text-[length:max(0.75rem,11px)] text-onwei-blue">
          {waiting
            ? waiting.note
            : selectedVariant.inStock
              ? preordering
                ? preorder?.tiers[preorder.liveIndex]?.insidersOnly
                  ? "Insider week: for Onwei Insiders. Pay in full today, ships with its gifts."
                  : "Pay in full today, ships with its gifts."
                : freeShippingThreshold
                  ? `Free shipping on orders over ${rupees(freeShippingThreshold)}`
                  : "Free shipping on bigger orders"
              : "Out of stock in this size/color"}
        </p>
      </div>
    </div>
  );
}
