"use client";

import type { ProductOffer } from "@onwei/core";
import { useState } from "react";
import { ProductImage } from "@/_components/ProductImage";
import { ScrollCarousel } from "./ScrollCarousel";
import { GiftIcon } from "./preorder/LapSteps";
import { track } from "../../lib/analytics/track";

// "Offers & gifts" on the product page (owner, 2026-12-14, from a Nykaa
// reference; no Figma frame, layout approved in chat): compact cards, no
// details box. The lap's gift reads like the bag's gift line (photo,
// product name, Free), Insider gifts show locked for everyone, and codes
// staff chose to show have a Copy button.

function CouponIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M9 15l6-6M9.5 9.5h.01M14.5 14.5h.01" />
    </svg>
  );
}

function LockIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function OfferCard({
  offer,
  productSlug,
}: {
  offer: ProductOffer;
  productSlug: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      track("product_offer_code_copied", { product_slug: productSlug, code });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex w-[14.5rem] shrink-0 items-center gap-2.5 rounded-[1rem] bg-onwei-beige p-2 text-onwei-blue">
      <span className="relative size-[3.25rem] shrink-0 overflow-hidden rounded-[0.75rem] bg-[#f0e9da]">
        {offer.imageUrl ? (
          <ProductImage
            src={offer.imageUrl}
            alt={offer.title}
            fill
            sizes="52px"
            loading="eager"
            className="object-cover"
          />
        ) : offer.kind === "GIFT" ? (
          <GiftIcon className="absolute inset-0 m-auto size-6" />
        ) : (
          <CouponIcon className="absolute inset-0 m-auto size-6" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <span className="w-full truncate font-display text-[length:max(0.8125rem,11px)] font-semibold uppercase leading-tight">
          {offer.title}
        </span>
        <span className="line-clamp-2 font-grotesk text-[length:max(0.6875rem,10px)] leading-snug text-onwei-blue/80">
          {offer.detail}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <span className="rounded-full bg-onwei-green px-1.5 py-px font-grotesk text-[length:max(0.5625rem,9px)] font-bold uppercase tracking-[0.06em]">
            {offer.tag}
          </span>
          {offer.locked ? (
            <span className="flex items-center gap-0.5 font-grotesk text-[length:max(0.625rem,9px)] text-onwei-blue/80">
              <LockIcon className="size-3" />
              {offer.locked}
            </span>
          ) : null}
          {offer.code ? (
            <button
              type="button"
              onClick={() => copy(offer.code!)}
              aria-label={`Copy code ${offer.code}`}
              className="ui-btn cursor-pointer rounded-full border border-onwei-blue px-1.5 py-px font-grotesk text-[length:max(0.5625rem,9px)] font-bold uppercase tracking-[0.06em]"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}
        </span>
      </span>
    </div>
  );
}

export function ProductOffers({
  offers,
  productSlug,
}: {
  offers: ProductOffer[];
  productSlug: string;
}) {
  if (offers.length === 0) return null;
  return (
    <section
      aria-label="Offers and gifts"
      className="flex w-full flex-col gap-1.5"
    >
      <h2 className="font-display text-[length:max(0.875rem,12px)] font-semibold uppercase text-onwei-blue">
        Offers &amp; gifts
        <span className="font-grotesk text-[length:max(0.75rem,11px)] font-normal normal-case text-onwei-blue/70">
          {" "}
          · {offers.length} available
        </span>
      </h2>
      <ScrollCarousel
        gap="gap-2"
        wrapperClassName="w-full gap-3!"
        trackClassName={offers.length < 2 ? "hidden" : ""}
      >
        {offers.map((offer) => (
          <OfferCard key={offer.id} offer={offer} productSlug={productSlug} />
        ))}
      </ScrollCarousel>
    </section>
  );
}
