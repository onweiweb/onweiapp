import Image from "@/_components/ScaledImage";
import Link from "next/link";
import { getStoreSettings } from "@onwei/core";
import { rupees } from "../../lib/messages/commerce";
import { MobileNav } from "./MobileNav";
import { SearchLink } from "./SearchLink";
import { NAV_LINKS } from "./navLinks";
import { CartButton } from "./commerce/CartButton";
import { PreorderBanner } from "./preorder/PreorderBanner";
import {
  cachedListHiddenCategorySlugs,
  cachedPreorderStatus,
} from "../../lib/cachedCatalog";
import { showsCategoryLink } from "../../lib/hiddenCategories";

// inverted swaps blue and green throughout (used by the About page): blue
// header zone, green announcement bar, green text and icons, with the
// recolored copies of the header SVGs from images/header/inverted.
// The same header on every page (owner, 2026-11-24). About Us and Contact
// used to have their own (wordmark logo, no insiders, shipping line only).
export async function SiteHeader({ inverted = false }: { inverted?: boolean }) {
  const [hiddenSlugs, { freeShippingThreshold }, preorderStatus] =
    await Promise.all([
      cachedListHiddenCategorySlugs(),
      getStoreSettings(),
      cachedPreorderStatus().catch(() => null),
    ]);
  const links = NAV_LINKS.filter((link) =>
    showsCategoryLink(link.href, hiddenSlugs),
  );
  const dir = inverted ? "/images/header/inverted" : "/images/header";
  const accent = inverted ? "text-onwei-green" : "text-onwei-blue";
  return (
    // bg-onwei-green: matches HeroSection's fix below it, so the top of the
    // page reads as one continuous colored zone instead of a white nav
    // strip butting into a yellow hero. Same caveat: best-effort, not yet
    // re-verified against Figma (API rate-limited).
    <>
      <div
        className={`flex w-full flex-col items-center ${inverted ? "bg-onwei-blue" : "bg-onwei-green"}`}
      >
        <div
          className={`mx-4 mt-3 flex w-full max-w-[85rem] items-center justify-center gap-6 overflow-hidden rounded-[1.25rem] px-6 py-2.5 desk:mx-10 desk:px-14 ${inverted ? "bg-onwei-green" : "bg-onwei-blue"}`}
        >
          <p
            className={`truncate font-display text-[length:max(0.875rem,11px)] font-normal uppercase leading-[normal] ${inverted ? "text-onwei-blue" : "text-onwei-white"} desk:whitespace-nowrap`}
          >
            {freeShippingThreshold > 0
              ? `Free shipping on orders over ${rupees(freeShippingThreshold)}`
              : "Free shipping on every order"}
          </p>
          <Image
            src={`${dir}/vector-divider.svg`}
            alt=""
            width={20}
            height={15}
            aria-hidden
            className="hidden shrink-0 desk:block"
          />
          <p
            className={`hidden whitespace-nowrap font-display text-[length:max(0.875rem,11px)] font-normal uppercase leading-[normal] desk:block ${inverted ? "text-onwei-blue" : "text-onwei-white"}`}
          >
            /on-way/ When you stop waiting to feel ready and just show up
          </p>
        </div>
      </div>

      {/* Only the nav row sticks, the announcement strip above scrolls
          away. A fragment (not one wrapping header) so the sticky range is
          the whole page, not just the header's own box. */}
      <header
        className={`sticky top-0 z-40 flex w-full flex-col items-center ${inverted ? "bg-onwei-blue" : "bg-onwei-green"}`}
      >
        {/* Mobile (node 761:4767): squiggle and the menu button on the left
          (see MobileNav.tsx), logo in the middle, search, account and bag on
          the right. */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center px-[1.125rem] py-[0.625rem] desk:hidden">
          <div className="flex items-center gap-2">
            <Image
              src={`${dir}/icon-mobile-squiggle.svg`}
              alt=""
              width={22}
              height={17}
              aria-hidden
            />
            <MobileNav inverted={inverted} hiddenSlugs={hiddenSlugs} />
          </div>
          <Link href="/" aria-label="Onwei home" className="block">
            <Image
              src={`${dir}/logo.svg`}
              alt="Onwei"
              width={72}
              height={34}
              priority
            />
          </Link>
          <div className="flex items-center justify-end gap-2.5">
            <SearchLink className={`h-[0.9375rem] w-[0.9375rem] ${accent}`} />
            <Link
              href="/account"
              aria-label="Account"
              className="ui-icon relative block h-[0.875rem] w-[0.875rem] after:absolute after:-inset-3.5 after:content-['']"
            >
              <Image
                src={`${dir}/icon-user-1.svg`}
                alt=""
                width={8}
                height={8}
                aria-hidden
                className="absolute left-[0.1875rem] top-0"
              />
              <Image
                src={`${dir}/icon-user-2.svg`}
                alt=""
                width={14}
                height={5.5}
                aria-hidden
                className="absolute left-0 top-[0.5312rem]"
              />
            </Link>
            <CartButton className="relative block h-[0.8125rem] w-[0.875rem] after:absolute after:-inset-3.5 after:content-['']">
              <Image
                src={`${dir}/icon-cart.svg`}
                alt=""
                fill
                sizes="14px"
                aria-hidden
              />
            </CartButton>
          </div>
        </div>

        <nav
          aria-label="Primary"
          className="relative hidden w-full items-center justify-center gap-x-6 gap-y-4 px-6 py-6 desk:flex desk:justify-between desk:px-14"
        >
          <Link href="/" aria-label="Onwei home" className="shrink-0">
            <Image
              src={`${dir}/logo.svg`}
              alt="Onwei"
              width={118}
              height={56}
              priority
            />
          </Link>

          <ul className="flex flex-wrap items-center justify-center gap-6 desk:gap-14">
            {links.map((link) => (
              <li key={link.label} className="relative">
                <Link
                  href={link.href}
                  className={`whitespace-nowrap font-grotesk text-label uppercase ${accent}`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex shrink-0 items-center gap-6">
            <div className="flex items-center gap-3">
              <SearchLink className={`h-[1.1875rem] w-[1.1875rem] ${accent}`} />
              <Link
                href="/account"
                aria-label="Account"
                className="ui-icon relative block h-[1.125rem] w-[1.125rem]"
              >
                <Image
                  src={`${dir}/icon-user-1.svg`}
                  alt=""
                  width={10}
                  height={10}
                  aria-hidden
                  className="absolute left-[0.25rem] top-0"
                />
                <Image
                  src={`${dir}/icon-user-2.svg`}
                  alt=""
                  width={18}
                  height={7}
                  aria-hidden
                  className="absolute left-0 top-[0.6875rem]"
                />
              </Link>
              <CartButton className="relative block h-[1.0625rem] w-[1.125rem]">
                <Image
                  src={`${dir}/icon-cart.svg`}
                  alt=""
                  fill
                  sizes="18px"
                  aria-hidden
                />
              </CartButton>
            </div>
          </div>
        </nav>
      </header>
      <PreorderBanner initial={preorderStatus} />
    </>
  );
}
