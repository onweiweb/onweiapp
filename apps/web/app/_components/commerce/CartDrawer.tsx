"use client";

import type { CartLineView, CartPreorder, ProductListItem } from "@onwei/core";

type PreorderGift = CartPreorder["gifts"][number];
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ProductImage } from "@/_components/ProductImage";
import { codeMessage, rupees } from "../../../lib/messages/commerce";
import { InsiderBox } from "./InsiderBox";
import { looksLikeInsiderId } from "./SignInPanel";
import { useCart } from "./CartProvider";
import { QuickAddButton } from "./QuickAddButton";
import { SheetHandle } from "../SheetHandle";

// Figma "Cart Drawer" (TgMpkXMC2QpghHlH6N63oV, 1217:3338 with items,
// 1217:3486 empty). Desktop 580px from the right; full width on phones (no
// mobile frame, approved to adapt in the same style). The free-shipping
// progress bar was removed (owner, 2026-12-11). Totals sit above the button so
// no fee is a surprise.

// A free gift in the bag, drawn like a bag item with "Free" for the price
// and no quantity or remove buttons (owner, 2026-12-11).
function GiftLine({ gift }: { gift: PreorderGift }) {
  return (
    <li className="flex gap-4 rounded-[1.25rem] bg-onwei-beige p-3">
      <span className="relative size-[6.125rem] shrink-0 overflow-hidden rounded-[1rem] bg-[#f0e9da]">
        {gift.imageUrl ? (
          <ProductImage
            src={gift.imageUrl}
            alt={gift.itemLabel}
            fill
            sizes="98px"
            className="object-cover"
          />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="absolute inset-0 m-auto size-8 text-onwei-blue"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            aria-hidden
          >
            <path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3.5-5-1s3 1 5 1zm0 0c1.5-3 5-3.5 5-1s-3 1-5 1z" />
          </svg>
        )}
      </span>
      <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-[length:max(1rem,13px)] font-semibold uppercase leading-tight text-onwei-blue">
            {gift.itemLabel}
          </p>
          <p className="font-grotesk text-[length:max(0.75rem,11px)] text-onwei-blue/80">
            {gift.quantity > 1
              ? `${gift.quantity} free with your order`
              : "Free with your order"}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-onwei-green px-2 py-0.5 font-grotesk text-[length:max(0.625rem,9px)] font-bold uppercase tracking-[0.06em] text-onwei-blue">
          Free
        </span>
      </div>
    </li>
  );
}

function Line({ line }: { line: CartLineView }) {
  const { setQuantity, busy } = useCart();
  const max = Math.min(10, line.stock);
  return (
    <li className="flex gap-4 rounded-[1.25rem] bg-onwei-beige p-3">
      <Link
        href={`/product/${line.productSlug}`}
        className="relative size-[6.125rem] shrink-0 overflow-hidden rounded-[1rem] bg-[#f0e9da]"
      >
        <ProductImage
          src={line.imageUrl ?? undefined}
          alt={line.productName}
          fill
          sizes="98px"
          className="object-cover"
        />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-display text-[length:max(1rem,13px)] font-semibold uppercase leading-tight text-onwei-blue">
              {line.productName}
            </p>
            {line.variantLabel ? (
              <p className="font-grotesk text-[length:max(0.75rem,11px)] text-onwei-blue/80">
                {line.variantLabel}
              </p>
            ) : null}
          </div>
          {/* The price after discounts (Insider, lap, offers), with the
              price before them struck through (owner, 2026-12-10). */}
          <p className="flex shrink-0 flex-col items-end text-right font-display text-[length:max(0.875rem,12px)] font-semibold text-onwei-blue">
            {line.discount > 0 ? (
              <span className="text-[length:max(0.75rem,11px)] font-medium text-onwei-blue/60 line-through">
                {rupees(line.subtotal)}
              </span>
            ) : null}
            {rupees(line.discount > 0 ? line.total : line.subtotal)}
          </p>
        </div>
        {line.issue ? (
          <p
            role="alert"
            className="font-grotesk text-[length:max(0.75rem,11px)] text-[#b91c1c]"
          >
            {line.issue === "OUT_OF_STOCK"
              ? "Sold out. Remove it to check out."
              : "No longer available. Remove it to check out."}
          </p>
        ) : line.adjusted ? (
          <p className="font-grotesk text-[length:max(0.75rem,11px)] text-onwei-blue">
            Only {line.stock} left, so we&apos;ve updated your quantity.
          </p>
        ) : null}
        <div className="flex items-center justify-between">
          {line.issue ? (
            <span />
          ) : (
            <div className="flex h-9 items-center rounded-full border border-onwei-blue text-onwei-blue">
              <button
                type="button"
                aria-label={`One less ${line.productName}`}
                disabled={busy}
                onClick={() => setQuantity(line.variantId, line.quantity - 1)}
                className="flex h-full w-9 items-center justify-center text-lg"
              >
                −
              </button>
              <span
                aria-live="polite"
                className="min-w-6 text-center font-grotesk text-[length:max(0.875rem,12px)]"
              >
                {line.quantity}
              </span>
              <button
                type="button"
                aria-label={`One more ${line.productName}`}
                disabled={busy || line.quantity >= max}
                onClick={() => setQuantity(line.variantId, line.quantity + 1)}
                className="flex h-full w-9 items-center justify-center text-lg disabled:opacity-40"
              >
                +
              </button>
            </div>
          )}
          <button
            type="button"
            aria-label={`Remove ${line.productName}`}
            disabled={busy}
            onClick={() => setQuantity(line.variantId, 0)}
            className="flex h-9 items-center gap-1 rounded-full px-2 font-grotesk text-[length:max(0.75rem,11px)] uppercase text-onwei-blue"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              aria-hidden
            >
              <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
            </svg>
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

function Recommendations({ excludeIds }: { excludeIds: string[] }) {
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const key = excludeIds.join(",");
  useEffect(() => {
    let alive = true;
    fetch(`/api/cart/recommended?exclude=${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { products?: ProductListItem[] } | null) => {
        if (alive && data?.products) setProducts(data.products);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  if (products.length === 0) return null;
  return (
    <section className="flex flex-col gap-4 border-t border-onwei-blue pt-6">
      {/* Owner, 2026-12-10: kept small so the bag's own items stay the focus. */}
      <h3 className="font-grotesk text-[length:max(0.8125rem,11px)] font-medium uppercase tracking-[0.06em] text-onwei-blue">
        You&apos;ll also love
      </h3>
      <div className="-mx-6 flex gap-3 overflow-x-auto px-6 pb-2 desk:-mx-8 desk:px-8">
        {products.map((product) => (
          <div
            key={product.id}
            className="flex w-[7.5rem] shrink-0 flex-col gap-1.5"
          >
            <Link
              href={`/product/${product.slug}`}
              className="relative size-[6rem] overflow-hidden rounded-[1rem] bg-[#f0e9da]"
            >
              <ProductImage
                src={product.image?.url}
                alt={product.image?.altText ?? product.name}
                fill
                sizes="96px"
                loading="eager"
                className="object-contain p-2"
              />
            </Link>
            <p className="truncate font-display text-[length:max(0.75rem,11px)] font-semibold uppercase text-onwei-blue">
              {product.name}
            </p>
            <p className="font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue">
              {rupees(product.priceRangeMinorUnits.min)}
            </p>
            <QuickAddButton
              productId={product.id}
              inStock={product.inStock}
              compact
              className="w-fit rounded-full border border-onwei-blue px-3 py-1 font-grotesk text-[length:max(0.6875rem,10px)] uppercase text-onwei-blue"
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function CodeBox() {
  const { cart, applyCode, removeCode, busy } = useCart();
  const [openBox, setOpenBox] = useState(false);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const inputId = useId();
  if (!cart) return null;

  const visibleCodes = cart.codes.filter((code) => !code.isInsiderCode);
  return (
    <div className="flex flex-col gap-2">
      {visibleCodes.map((code) => (
        <div
          key={code.code}
          className="flex items-start justify-between gap-3 font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue"
        >
          <span>
            <span className="font-bold">{code.code}</span>{" "}
            {code.applied ? (
              "applied"
            ) : (
              <span className="text-[#b91c1c]">{codeMessage(code)}</span>
            )}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => removeCode(code.code)}
            className="shrink-0 underline underline-offset-2"
          >
            Remove
          </button>
        </div>
      ))}

      {openBox ? (
        <form
          className="flex flex-col gap-1.5"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!value.trim()) return;
            if (looksLikeInsiderId(value)) {
              setMessage(
                "That's an Insider ID. Log in with it in the Insider box below.",
              );
              return;
            }
            const result = await applyCode(value.trim());
            setMessage(result.ok ? null : (result.message ?? null));
            if (result.ok) {
              setValue("");
              setOpenBox(false);
            }
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            Discount code
          </label>
          <div className="flex gap-2">
            <input
              id={inputId}
              value={value}
              onChange={(event) => {
                setValue(event.target.value.toUpperCase());
                setMessage(null);
              }}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="Enter code"
              className="h-10 min-w-0 flex-1 rounded-full border border-onwei-blue bg-onwei-white px-4 font-grotesk text-[length:max(0.875rem,16px)] uppercase text-onwei-blue placeholder:normal-case placeholder:text-onwei-blue/50"
            />
            <button
              type="submit"
              disabled={busy || !value.trim()}
              className="h-10 rounded-full bg-onwei-blue px-5 font-grotesk text-[length:max(0.75rem,11px)] uppercase text-onwei-beige disabled:opacity-60"
            >
              Apply
            </button>
          </div>
          {message ? (
            <p
              role="alert"
              className="font-grotesk text-[length:max(0.75rem,11px)] text-[#b91c1c]"
            >
              {message}
            </p>
          ) : null}
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpenBox(true)}
          className="w-fit font-display text-[length:max(0.875rem,12px)] font-semibold uppercase text-onwei-blue underline underline-offset-4"
        >
          Add discount code
        </button>
      )}
    </div>
  );
}

function Totals() {
  const { cart, updating } = useCart();
  if (!cart) return null;
  const p = cart.pricing;
  const row =
    "flex justify-between font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue";
  return (
    <div
      aria-busy={updating}
      className={`flex flex-col gap-1 transition-opacity ${updating ? "opacity-50" : ""}`}
    >
      <dl className="flex flex-col gap-1">
        <div className={row}>
          <dt>Subtotal</dt>
          <dd>{rupees(p.subtotal)}</dd>
        </div>
        {p.discounts
          .filter((d) => d.amount > 0)
          .map((d) => (
            <div key={d.label} className={row}>
              <dt>{d.label}</dt>
              <dd>−{rupees(d.amount)}</dd>
            </div>
          ))}
        <div className={row}>
          <dt>Delivery</dt>
          <dd>{p.shippingFee === 0 ? "Free" : rupees(p.shippingFee)}</dd>
        </div>
        <div
          className={`${row} border-t border-onwei-blue/20 pt-1 font-semibold`}
        >
          <dt>Total</dt>
          <dd>{rupees(p.total)}</dd>
        </div>
      </dl>
      <p className="font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/70">
        Inclusive of all taxes
      </p>
    </div>
  );
}

function EmptyCart({
  onClose,
  preorderOnly,
}: {
  onClose: () => void;
  preorderOnly: boolean;
}) {
  if (preorderOnly) {
    // Pre-order mode with no lap running: the bag is shut until pre-orders
    // open or the shop goes live.
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <h2 className="font-display text-[length:max(2.5rem,30px)] font-bold uppercase leading-[0.95] text-onwei-blue">
          Pre-orders
          <br />
          are on
        </h2>
        <p className="max-w-[22rem] font-grotesk text-[length:max(0.875rem,12px)] text-onwei-blue">
          Pre-orders aren&apos;t open right now. The bag opens with the next
          pre-order lap or at launch.
        </p>
        <Link
          href="/collection/all"
          onClick={onClose}
          className="ui-btn rounded-full bg-onwei-blue px-6 py-3 font-grotesk text-[length:max(0.8125rem,11px)] uppercase text-onwei-beige"
        >
          See what&apos;s on pre-order
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="relative">
        <p className="absolute -top-10 right-0 font-script text-[length:max(1.25rem,16px)] uppercase text-onwei-blue">
          Serve. Rally. Repeat.
        </p>
        <h2 className="font-display text-[length:max(2.5rem,30px)] font-bold uppercase leading-[0.95] text-onwei-blue">
          Made for
          <br />
          everyday{" "}
          <span className="underline decoration-2 underline-offset-8">
            play
          </span>
        </h2>
      </div>
      <Link
        href="/collection/pickleball"
        onClick={onClose}
        className="ui-btn rounded-full bg-onwei-blue px-6 py-3 font-grotesk text-[length:max(0.8125rem,11px)] uppercase text-onwei-beige"
      >
        Shop pickleball
      </Link>
    </div>
  );
}

export function CartDrawer() {
  const { cart, open, setOpen, notice, clearNotice, updating } = useCart();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [detailsOpen, setDetailsOpen] = useState(true);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, [tabindex]:not([tabindex="-1"])',
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open, setOpen]);

  if (!open) return null;
  const empty = !cart || cart.lines.length === 0;
  const close = () => {
    setOpen(false);
    clearNotice();
  };

  return (
    <div className="fixed inset-0 z-[60]">
      <button
        type="button"
        aria-label="Close bag"
        onClick={close}
        className="absolute inset-0 bg-onwei-blue/40"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`absolute inset-y-0 right-0 flex w-full flex-col outline-none desk:w-[36.25rem] ${empty ? "bg-onwei-green" : "bg-onwei-white"}`}
      >
        <SheetHandle
          panelRef={panelRef}
          onClose={close}
          label="Close bag"
          className="-mb-4 text-onwei-blue"
        />
        <div className="flex items-center justify-between px-6 py-5 desk:px-8">
          <h2
            id={titleId}
            className="font-display text-[length:max(2rem,26px)] font-bold uppercase leading-none text-onwei-blue"
          >
            Cart
          </h2>
          {/* Owner, 2026-12-11: shoppers couldn't tell how to go back and
              add something else. */}
          {!empty ? (
            <Link
              href="/collection/all"
              onClick={close}
              className="ml-auto mr-2 font-grotesk text-[length:max(0.8125rem,11px)] uppercase text-onwei-blue underline underline-offset-4"
            >
              Keep shopping
            </Link>
          ) : null}
          <button
            type="button"
            onClick={close}
            aria-label="Close bag"
            className="flex size-10 items-center justify-center text-onwei-blue"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              aria-hidden
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {notice ? (
          <p
            role="status"
            className={`mx-6 mb-3 rounded-[0.75rem] px-4 py-2 font-grotesk text-[length:max(0.8125rem,11px)] desk:mx-8 ${notice.tone === "error" ? "bg-onwei-blue text-onwei-beige" : "bg-onwei-beige text-onwei-blue"}`}
          >
            {notice.text}
          </p>
        ) : null}

        {empty ? (
          <EmptyCart
            onClose={close}
            preorderOnly={Boolean(cart?.preorderOnly)}
          />
        ) : (
          <>
            <div className="flex-1 overflow-y-auto">
              <div className="flex flex-col gap-6 px-6 py-6 desk:px-8">
                <ul className="flex flex-col gap-3">
                  {cart.lines.map((line) => (
                    <Line key={line.variantId} line={line} />
                  ))}
                  {cart.preorder?.gifts.map((gift) => (
                    <GiftLine
                      key={`${gift.variantId}-${gift.reason}`}
                      gift={gift}
                    />
                  ))}
                </ul>
                <Recommendations
                  excludeIds={cart.lines.map((l) => l.productId)}
                />
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-3 border-t border-onwei-blue bg-onwei-beige px-6 py-5 desk:px-8">
              {/* Phones: the details (codes, totals, gift, Insider box) fold
                  down to one Total line so the items stay in view (owner,
                  2026-12-11). Computers always show them. */}
              <button
                type="button"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((open) => !open)}
                className="-mt-1 flex items-center justify-between gap-3 font-grotesk text-[length:max(0.875rem,12px)] text-onwei-blue desk:hidden"
              >
                <span className="font-semibold">
                  Total {rupees(cart.pricing.total)}
                </span>
                <span className="flex items-center gap-1 text-[length:max(0.75rem,11px)] uppercase">
                  {detailsOpen ? "Hide details" : "Show details"}
                  <svg
                    viewBox="0 0 24 24"
                    className={`size-4 transition-transform ${detailsOpen ? "" : "rotate-180"}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </span>
              </button>
              {/* Codes, totals and the Insider box scroll on their own when
                  they're taller than about half a phone screen, so the bag
                  items above and the button below stay in view. */}
              <div
                className={`flex max-h-[45dvh] flex-col gap-3 overflow-y-auto desk:max-h-none ${detailsOpen ? "" : "max-desk:hidden"}`}
              >
                <CodeBox />
                <Totals />
                <InsiderBox />
              </div>
              {cart.canCheckout ||
              (cart.insidersOnly &&
                cart.lines.length > 0 &&
                cart.lines.every((line) => line.issue === null)) ? (
                // Insider week: an Insider who isn't signed in yet signs in
                // at checkout; anyone else gets the Insiders pop-up there.
                <Link
                  href="/checkout"
                  aria-disabled={updating}
                  data-no-loader={updating ? "" : undefined}
                  onClick={(event) => {
                    // Wait for the new total before leaving the bag.
                    if (updating) {
                      event.preventDefault();
                      return;
                    }
                    close();
                  }}
                  className="flex h-12 items-center justify-center rounded-full bg-onwei-blue px-6 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-beige"
                >
                  {cart.canCheckout
                    ? `Continue to checkout - ${rupees(cart.pricing.total)}`
                    : cart.signedIn
                      ? "Continue to checkout"
                      : "Sign in to check out"}
                </Link>
              ) : (
                <p
                  role="alert"
                  className="rounded-full bg-onwei-blue/10 px-4 py-3 text-center font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue"
                >
                  Remove the items marked above to check out.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
