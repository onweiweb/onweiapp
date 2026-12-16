import type { Metadata } from "next";
import Image from "@/_components/ScaledImage";
import {
  cachedListActiveProductsByCategorySlug as listActiveProductsByCategorySlug,
  cachedListInstagramPhotos as listInstagramPhotos,
  cachedListMarqueeItems as listMarqueeItems,
  cachedListPublishedArticles as listPublishedArticles,
  cachedListSurfaceReviews as listSurfaceReviews,
  cachedListValueProps as listValueProps,
  cachedListHiddenCategorySlugs,
  cachedSitePhotos,
} from "../lib/cachedCatalog";
import type {
  ArticleListItem,
  ProductListItem,
  ResolvedSitePhoto,
  ReviewListItem,
  SitePhotoMap,
  ValuePropItem,
} from "@onwei/core";
import { SitePhoto, focusClass } from "@/_components/SitePhoto";
import { SiteHeader } from "@/_components/SiteHeader";
import { SiteFooter } from "@/_components/SiteFooter";
import { ProductCard } from "@/_components/ProductCard";
import { ShopTabs, type ShopTab } from "@/_components/ShopTabs";
import { MarqueeBar } from "@/_components/MarqueeBar";
import { ValueProps } from "@/_components/ValueProps";
import { InstagramGrid } from "@/_components/InstagramGrid";
import { ReviewWall } from "@/_components/ReviewWall";
import { JoinMovementSection } from "@/_components/JoinMovementSection";
import { ScrollCarousel } from "@/_components/ScrollCarousel";
import { ScrollReveal } from "@/_components/ScrollReveal";
import { YouTubeVideo } from "@/_components/YouTubeVideo";
import { TrackedLink } from "@/_components/TrackedLink";
import { StarRow } from "@/_components/StarRow";
import { CtaLink } from "@/_components/CtaLink";
import { formatArticleDate } from "../lib/formatDate";
import { getSiteSetting, youtubeEmbedFromLink } from "@onwei/core";
import { WriteReviewButton } from "@/_components/WriteReviewButton";
import { MoversHeading } from "@/_components/MoversHeading";
import { TextLines } from "@/_components/TextLines";
import { getSiteContentForRequest } from "../lib/siteContent";
import type { SiteTextMap } from "@onwei/core";

function HeroSection({
  marqueeItems,
  photos,
  text,
}: {
  marqueeItems: string[];
  photos: SitePhotoMap;
  text: SiteTextMap;
}) {
  return (
    // bg-onwei-green: best-effort match, not confirmed against Figma,
    // the section previously had no background at all (rendered white).
    // Figma's API is rate-limited right now; re-verify the exact fill once
    // access resets.
    <section className="flex flex-col items-center gap-3 bg-onwei-green pb-3 desk:gap-6 desk:pb-14">
      <div className="flex w-full max-w-[90rem] flex-col gap-3 px-3 desk:gap-6 desk:px-11 desk:flex-row">
        {/* Mobile frame (node 761:4804): 366x475 tile. The script line, arrow
            and underline are absolutely placed from that frame's own
            coordinates (left as % of tile width, top in rem, so they track the
            fluid root unit); from desk up they flow inline as in the desktop
            frame. */}
        <div className="relative flex h-[29.6875rem] w-full flex-col justify-end gap-[1.125rem] overflow-hidden rounded-[1.25rem] px-6 py-24 desk:h-[39.6875rem] desk:gap-8 desk:rounded-[1.875rem] desk:px-14">
          <SitePhoto
            photo={photos["home.hero.pickleball"]}
            sizes="(min-width: 768px) 45vw, 100vw"
          />
          <div className="absolute inset-0 bg-black/30" />
          {/* Client feedback 2026-11-16: the stamp on this banner too. */}
          <Image
            src="/images/hero/badge-stamp.svg"
            alt=""
            width={70}
            height={70}
            aria-hidden
            className="absolute right-[8.06%] top-[5.78%] h-[3.4125rem] w-[3.6563rem] desk:bottom-[81.59%] desk:left-[81.35%] desk:right-[6.92%] desk:top-[6.94%] desk:h-auto desk:w-auto"
          />
          <div className="relative flex flex-col gap-[1.125rem] desk:gap-8">
            <h1 className="font-display text-[2.75rem] font-bold uppercase leading-[0.9] text-onwei-beige desk:text-display-xl">
              {`${text["home.hero.pickleball.title1"]} `}
              <br className="desk:hidden" />
              {text["home.hero.pickleball.title2"]}
            </h1>
            <CtaLink
              href="/collection/pickleball"
              className="w-fit bg-onwei-beige text-onwei-blue"
            >
              {text["home.hero.pickleball.button"]}
            </CtaLink>
          </div>
          {/* Desktop (node 758:2265): script note, arrow and underline are
              absolute in the card, coordinates from Figma (x, y in px / 16). */}
          <p className="absolute left-[26.1875rem] top-[19.1925rem] hidden whitespace-nowrap font-script text-script-md uppercase leading-none text-onwei-beige desk:block">
            {text["home.hero.pickleball.note"]}
          </p>
          <Image
            src="/images/hero/arrow-1.svg"
            alt=""
            width={22}
            height={48}
            aria-hidden
            className="absolute left-[29.24rem] top-[20.882rem] hidden -rotate-[165deg] desk:block"
          />
          <Image
            src="/images/hero/underline-3.svg"
            alt=""
            width={185}
            height={7}
            aria-hidden
            className="absolute left-[26.5rem] top-[29.5675rem] hidden desk:block"
          />
          <p
            aria-hidden
            className="absolute left-[55.5%] top-[13.279rem] whitespace-nowrap font-script text-[1rem] uppercase leading-none text-onwei-beige desk:hidden"
          >
            {text["home.hero.pickleball.note"]}
          </p>
          <Image
            src="/images/hero/arrow-1.svg"
            alt=""
            width={20}
            height={43}
            aria-hidden
            className="absolute left-[70.3%] top-[14.956rem] h-[2.7119rem] w-[1.2429rem] -rotate-[165deg] desk:hidden"
          />
          <Image
            src="/images/hero/underline-1.svg"
            alt=""
            width={109}
            height={5}
            aria-hidden
            className="absolute left-[65%] top-[20.841rem] h-[0.3125rem] w-[6.8125rem] desk:hidden"
          />
        </div>

        {/* Mobile frame (node 761:4814), same treatment: badge stamp top
            right, underline under "own way", arrow and script bottom right.
            Client feedback 2026-11-16: Pilates comes first (order-first). */}
        <div className="relative order-first flex h-[29.6875rem] w-full flex-col justify-end gap-6 overflow-hidden rounded-[1.25rem] px-6 py-24 desk:h-[39.6875rem] desk:gap-8 desk:rounded-[1.875rem] desk:px-14">
          {/* Shown first (order-first), so this is the photo to load first. */}
          <SitePhoto
            photo={photos["home.hero.pilates"]}
            priority
            sizes="(min-width: 768px) 45vw, 100vw"
          />
          <div className="absolute inset-0 bg-black/30" />
          <Image
            src="/images/hero/badge-stamp.svg"
            alt=""
            width={70}
            height={70}
            aria-hidden
            className="absolute right-[8.06%] top-[5.78%] h-[3.4125rem] w-[3.6563rem] desk:bottom-[81.59%] desk:left-[81.35%] desk:right-[6.92%] desk:top-[6.94%] desk:h-auto desk:w-auto"
          />
          <div className="relative flex flex-col gap-6 desk:gap-8">
            <h2 className="font-display text-[2.75rem] font-bold uppercase leading-[0.9] text-onwei-beige desk:whitespace-nowrap desk:text-display-xl">
              {text["home.hero.pilates.title1"]}
              <br />
              {`${text["home.hero.pilates.title2"]} `}
              <br className="desk:hidden" />
              {text["home.hero.pilates.title3"]}
            </h2>
            <CtaLink
              href="/collection/pilates"
              className="w-fit bg-onwei-beige text-onwei-blue"
            >
              {text["home.hero.pilates.button"]}
            </CtaLink>
          </div>
          <p className="absolute left-[18.75rem] top-[33.6925rem] hidden whitespace-nowrap font-script text-script-md uppercase leading-none text-onwei-beige desk:block">
            {`${text["home.hero.pilates.note1"]} ${text["home.hero.pilates.note2"]}`}
          </p>
          <Image
            src="/images/hero/arrow-2.svg"
            alt=""
            width={22}
            height={48}
            aria-hidden
            className="absolute left-[24.522rem] top-[29.738rem] hidden -rotate-[37.56deg] desk:block"
          />
          <Image
            src="/images/hero/underline-1.svg"
            alt=""
            width={344}
            height={5}
            aria-hidden
            className="absolute left-[16.9375rem] top-[29.1925rem] hidden desk:block"
          />
          <p
            aria-hidden
            className="absolute left-[53%] top-[23.716rem] whitespace-pre font-script text-[1.25rem] uppercase leading-none text-onwei-beige desk:hidden"
          >
            {`${text["home.hero.pilates.note1"]} \n${text["home.hero.pilates.note2"]}`}
          </p>
          <Image
            src="/images/hero/arrow-2.svg"
            alt=""
            width={20}
            height={43}
            aria-hidden
            className="absolute left-[60.3%] top-[20.299rem] h-[2.7119rem] w-[1.2429rem] -rotate-[57.52deg] desk:hidden"
          />
          <Image
            src="/images/hero/underline-1.svg"
            alt=""
            width={201}
            height={5}
            aria-hidden
            className="absolute left-[1.6875rem] top-[20.404rem] h-[0.3125rem] w-[12.5625rem] desk:hidden"
          />
        </div>
      </div>

      <div className="w-full max-w-[85rem] px-3 desk:px-0">
        <MarqueeBar items={marqueeItems} />
      </div>
    </section>
  );
}

function ShowcaseSection({
  valueProps,
  desktopVideoUrl,
  mobileVideoUrl,
  cover,
  text,
}: {
  text: SiteTextMap;
  cover: ResolvedSitePhoto;
  valueProps: ValuePropItem[];
  desktopVideoUrl: string | null;
  mobileVideoUrl: string | null;
}) {
  // Client feedback 2026-11-16: heading on mobile too, desktop video 16:9
  // with the three cards in a row under it, mobile video 9:16 with the
  // cards sliding in one by one as you scroll, and no marquee here (the
  // banners already have one).
  return (
    <section className="flex flex-col items-center bg-onwei-green px-3 pb-14 pt-14 desk:px-14 desk:pb-20 desk:pt-20">
      <div className="flex w-full max-w-[90rem] flex-col gap-8 desk:gap-12">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 desk:justify-start">
          <h2 className="text-center font-display text-[2.25rem] font-bold uppercase leading-[0.9] text-onwei-blue desk:text-left desk:text-display-md">
            {text["home.video.title"]}
          </h2>
          <span className="flex items-center gap-2">
            <Image
              src="/images/showcase/arrow-rotate.svg"
              alt=""
              width={22}
              height={48}
              aria-hidden
              className="h-[2.25rem] w-auto -rotate-90 desk:h-[3rem]"
            />
            <span className="whitespace-nowrap font-script text-[1.25rem] uppercase leading-none text-onwei-blue desk:text-script-md">
              {text["home.video.note"]}
            </span>
          </span>
        </div>

        <YouTubeVideo
          embedUrl={desktopVideoUrl ?? mobileVideoUrl}
          poster={cover.src}
          posterAlt={cover.alt}
          posterClassName={focusClass(cover)}
          title={text["home.video.title"].replace(/\.$/, "")}
          sizes="(min-width: 1440px) 1328px, 92vw"
          className="aspect-video rounded-[1.875rem] max-desk:hidden"
        />
        <YouTubeVideo
          embedUrl={mobileVideoUrl ?? desktopVideoUrl}
          poster={cover.mobileSrc}
          posterAlt={cover.alt}
          posterClassName={focusClass(cover)}
          title={text["home.video.title"].replace(/\.$/, "")}
          sizes="90vw"
          className="mx-auto aspect-[9/16] max-w-[22rem] rounded-[1.25rem] desk:hidden"
        />

        <div className="flex flex-col gap-6 overflow-hidden desk:flex-row">
          {valueProps.map((prop, index) => (
            <ScrollReveal
              key={prop.title}
              variant="slide-in"
              delay={index * 0.08}
              className="flex flex-1"
            >
              <ValueProps items={[prop]} row />
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function TestimonialTile({
  review,
  photo,
  textAtTop = false,
  fallback,
}: {
  review: ReviewListItem | undefined;
  photo: ResolvedSitePhoto;
  /**
   * Owner, 2026-12-10 (new photos): the pickleball line and button sit at
   * the top so they don't cover the paddle; pilates keeps them centred.
   */
  textAtTop?: boolean;
  /**
   * Owner, 2026-12-10: with no review picked for the homepage yet, the tile
   * still shows its photo with a short line and a shop button. A review
   * picked in admin (Homepage hero) takes its place by itself.
   */
  fallback: { line: string; href: string; cta: string };
}) {
  return (
    <div
      className={`relative flex h-[26.25rem] w-full max-w-[23.4375rem] shrink-0 flex-col items-center ${!review && textAtTop ? "justify-start pt-12 desk:pt-14" : "justify-center"} gap-8 overflow-hidden rounded-[1.875rem] p-8 max-desk:hidden desk:h-[31.125rem] desk:gap-14`}
    >
      <SitePhoto photo={photo} alt="" sizes="375px" />
      {/* Lighter than before (was 50%) to match the owner's reference
          screenshots of the new photos (2026-12-10); the text stays readable. */}
      <div className="absolute inset-0 bg-black/35" />
      {review ? (
        <>
          <div className="relative flex flex-col items-center gap-8 text-center text-onwei-beige">
            <StarRow count={review.rating} />
            {review.title ? (
              <p className="font-grotesk text-body font-bold">{review.title}</p>
            ) : null}
            <p className="max-w-[17.0625rem] font-grotesk text-body">
              {review.body}
            </p>
          </div>
          <Image
            src="/images/product-grid/carousel-dots.svg"
            alt=""
            width={68}
            height={10}
            aria-hidden
            className="relative"
          />
        </>
      ) : (
        <div className="relative flex flex-col items-center gap-8 text-center text-onwei-beige">
          <p className="font-display text-[2.25rem] font-bold uppercase leading-[0.95]">
            {fallback.line}
          </p>
          <CtaLink
            href={fallback.href}
            className="bg-onwei-beige text-onwei-blue"
          >
            {fallback.cta}
          </CtaLink>
        </div>
      )}
    </div>
  );
}

// One tab's worth of the shop row: the review tile then the product cards.
// The tile photo differs per tab (Figma 758:2329 vs 758:2637).
function ShopPanel({
  products,
  testimonial,
  tilePhoto,
  textAtTop = false,
  fallback,
}: {
  products: ProductListItem[];
  testimonial: ReviewListItem | undefined;
  tilePhoto: ResolvedSitePhoto;
  textAtTop?: boolean;
  fallback: { line: string; href: string; cta: string };
}) {
  return (
    // Mobile (node 761:4877 "Shop"): a horizontal-scroll carousel, not a
    // wrapping grid. At desk:+ it reverts to the desktop row, which already
    // fits everything on one line at 1440px so the scroll track is hidden.
    <ScrollCarousel
      gap="gap-8"
      // Owner, 2026-12-10: a full row (tile + 3 cards) spreads edge to
      // edge; fewer sit side by side from the left instead of leaving gaps.
      className={`max-w-[90rem] items-start desk:flex-wrap ${products.length + 1 >= 4 ? "desk:justify-between" : "desk:justify-start desk:gap-x-8"}`}
      trackClassName="hidden"
    >
      <TestimonialTile
        review={testimonial}
        photo={tilePhoto}
        textAtTop={textAtTop}
        fallback={fallback}
      />
      {products.map((product) => (
        <ProductCard key={product.id} product={product} eager />
      ))}
    </ScrollCarousel>
  );
}

function AboutSection({
  photo,
  text,
}: {
  photo: ResolvedSitePhoto;
  text: SiteTextMap;
}) {
  return (
    <section className="relative flex flex-col items-center bg-onwei-purple px-3 py-14 desk:px-14 desk:py-[4.5rem]">
      <div className="flex w-full max-w-[90rem] flex-col items-center gap-8 desk:flex-row desk:items-end desk:justify-between">
        <div className="flex w-full max-w-[39.9375rem] flex-col items-center gap-7 text-center desk:relative desk:items-stretch desk:gap-8 desk:text-left">
          {/* Desktop (node 758:2356): circle and underlines are pinned to the
              column, x/y from Figma (px / 16), so they sit on the words at the
              designed size. Mobile pins its own set to the section. */}
          <Image
            src="/images/about/circle-move.svg"
            alt=""
            width={199}
            height={74}
            aria-hidden
            className="pointer-events-none absolute left-[14.625rem] top-[-0.2269rem] hidden desk:block"
          />
          <Image
            src="/images/about/underline-1.svg"
            alt=""
            width={213}
            height={7}
            aria-hidden
            className="pointer-events-none absolute left-[20.3125rem] top-[8.1875rem] hidden desk:block"
          />
          <Image
            src="/images/about/underline-2.svg"
            alt=""
            width={248}
            height={7}
            aria-hidden
            className="pointer-events-none absolute left-[21.375rem] top-[12.625rem] hidden desk:block"
          />
          {/* Mobile (node 761:4849): the three underlines are pinned to the
              section, left as % of width and top in rem, from that frame. */}
          <Image
            src="/images/about/underline-mobile-1.svg"
            alt=""
            width={89}
            height={3}
            aria-hidden
            className="pointer-events-none absolute left-[55.38%] top-[5.886rem] desk:hidden"
          />
          <Image
            src="/images/about/underline-mobile-2.svg"
            alt=""
            width={114}
            height={4}
            aria-hidden
            className="pointer-events-none absolute left-[58.72%] top-[8.323rem] desk:hidden"
          />
          <Image
            src="/images/about/underline-mobile-3.svg"
            alt=""
            width={142}
            height={5}
            aria-hidden
            className="pointer-events-none absolute left-[55.9%] top-[10.698rem] desk:hidden"
          />
          <p className="font-display text-[2.25rem] font-bold uppercase leading-[1.1] text-onwei-white desk:text-[4rem]">
            Built to{" "}
            <span className="relative inline-block">
              <span className="relative">move</span>
            </span>
            ,
            <br />
            Built with{" "}
            <span className="relative inline-block">
              <span className="relative">intent</span>
            </span>
            ,
            <br />
            Built by an{" "}
            <span className="relative inline-block">
              <span className="relative">athlete</span>
            </span>
            .
          </p>
          <div className="flex w-full max-w-[20.3125rem] flex-col gap-6 desk:max-w-none">
            {/* Mobile (761:4854) and desktop (758:2361) tell it in
                different words, so both are kept. Client feedback
                2026-11-16: mobile stops after "...and everything else." so
                the button sits higher. */}
            <p className="font-grotesk text-body text-onwei-white desk:hidden">
              <TextLines text={text["home.about.bodyPhone"]} />
            </p>
            <p className="max-w-[30.25rem] font-grotesk text-body text-onwei-white max-desk:hidden">
              <TextLines text={text["home.about.body"]} />
            </p>
            <CtaLink
              href="/about"
              className="w-full bg-onwei-beige text-onwei-blue desk:w-fit"
            >
              <span className="desk:hidden">
                {text["home.about.buttonPhone"]}
              </span>
              <span className="max-desk:hidden">
                {text["home.about.button"]}
              </span>
            </CtaLink>
          </div>
        </div>
        <div className="relative h-[25rem] w-full max-w-[37.5rem] desk:h-[32.375rem]">
          <SitePhoto
            photo={photo}
            sizes="((min-width: 768px)) 42vw, 100vw"
            className="rounded-[1.25rem] desk:rounded-[1.875rem]"
          />
          {/* Mobile frame (node 761:4864): runner overlapping the photo's
              top right corner. */}
          <Image
            src="/images/about/runner-mobile.svg"
            alt=""
            width={113}
            height={203}
            aria-hidden
            className="pointer-events-none absolute -top-3 right-0 h-[12.6875rem] w-[7.0625rem] desk:hidden"
          />
        </div>
      </div>
    </section>
  );
}

// Static, no blog/article model exists in this codebase (see
// docs/DATABASE_SCHEMA.md). All three posts, dates and body copy are
// hardcoded straight from the Figma file.
// Was 100% hardcoded lorem-ipsum placeholder with href="#" dead links (see
// docs/OPEN_DECISIONS.md's SEO entry), now backed by the real Article
// model. "Explore blogs" opens the /journal index.
function JournalSection({
  articles,
  text,
}: {
  articles: ArticleListItem[];
  text: SiteTextMap;
}) {
  if (articles.length === 0) return null;

  return (
    <section className="flex flex-col items-center bg-onwei-white px-3 py-14 desk:px-14 desk:py-24">
      <div className="flex w-full max-w-[90rem] flex-col gap-[3.125rem]">
        {/* Desktop (758:2485) puts the title left and the button right, the
            underline hangs under "playbook" (x 289, 3.9rem down) without
            adding height. Mobile (761:5155) stacks them, centered. */}
        <div className="relative flex w-full flex-col items-center gap-6 desk:flex-row desk:items-end desk:justify-between">
          <div className="relative">
            <p className="text-center font-display text-[2.5rem] font-bold uppercase leading-[0.9] text-onwei-blue desk:text-left desk:text-display-md">
              from the <br className="desk:hidden" />
              playbook
            </p>
            <Image
              src="/images/journal/underline.svg"
              alt=""
              width={321}
              height={6}
              aria-hidden
              className="pointer-events-none absolute left-[calc(50%-6.0312rem)] top-[4.5rem] w-[12.0625rem] max-w-none desk:left-[18.0625rem] desk:top-[3.88rem] desk:w-[20.0625rem]"
            />
          </div>
          <CtaLink
            href="/journal"
            analytics={{
              event: "blog_nav_clicked",
              props: { target: "all_blogs", source: "home" },
            }}
            className="bg-onwei-blue text-onwei-beige max-desk:py-2.5"
          >
            <span className="desk:hidden">
              {text["home.journal.buttonPhone"]}
            </span>
            <span className="max-desk:hidden">
              {text["home.journal.button"]}
            </span>
          </CtaLink>
        </div>

        {/* Mobile (761:5161): a carousel of 302.67px cards that opens with
            the middle card centered. From desk up it is an even 3-column
            row (flex-1, no fixed width). */}
        <ScrollCarousel
          gap="gap-6"
          className="desk:overflow-visible"
          trackClassName="hidden"
          centerChildOnMount={1}
        >
          {articles.map((post) => (
            <article
              key={post.slug}
              className="flex w-[18.9167rem] shrink-0 flex-col gap-3 desk:w-auto desk:flex-1 desk:shrink"
            >
              <div className="relative aspect-[416/280] w-full overflow-hidden rounded-[1.25rem] bg-[#d4d4d4]">
                {post.coverImageUrl ? (
                  <Image
                    src={post.coverImageUrl}
                    alt=""
                    fill
                    sizes="((min-width: 768px)) 33vw, 100vw"
                    className="object-cover"
                  />
                ) : null}
              </div>
              <div className="flex flex-col items-start gap-6 text-onwei-blue">
                <div className="flex w-full flex-col gap-3">
                  <div className="flex flex-col gap-2">
                    {post.publishedAt ? (
                      <p className="font-grotesk text-[length:max(0.6875rem,11px)] font-light leading-[1.2143]">
                        {formatArticleDate(post.publishedAt)}
                      </p>
                    ) : null}
                    <p className="line-clamp-2 font-display text-[length:max(1.125rem,11px)] font-medium uppercase leading-[1.3] tracking-[0.0135rem] desk:line-clamp-1">
                      {post.title}
                    </p>
                  </div>
                  {post.excerpt ? (
                    <p className="line-clamp-2 font-grotesk text-body">
                      {post.excerpt}
                    </p>
                  ) : null}
                </div>
                <TrackedLink
                  analytics={{
                    event: "blog_card_clicked",
                    props: { post_slug: post.slug, source: "home" },
                  }}
                  href={`/journal/${post.slug}`}
                  className="font-display text-[length:max(1rem,11px)] capitalize leading-[1.3] tracking-[0.012rem] underline"
                >
                  {text["home.journal.readMore"]}
                </TrackedLink>
              </div>
            </article>
          ))}
        </ScrollCarousel>
      </div>
    </section>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const { text } = await getSiteContentForRequest();
  return {
    title: text["seo.home.title"],
    description: text["seo.home.description"],
    alternates: { canonical: "/" },
  };
}

// No live Instagram feed integration exists, photos are CMS-editable
// (InstagramPhoto) rather than a real feed, but no longer hardcoded here.
export default async function HomePage() {
  const [
    pickleballCollection,
    pilatesCollection,
    heroTestimonial,
    wallReviews,
    heroMarqueeItems,
    valueProps,
    instagramPhotos,
    articles,
    settings,
    hiddenSlugs,
    photos,
    { text },
  ] = await Promise.all([
    listActiveProductsByCategorySlug("pickleball"),
    listActiveProductsByCategorySlug("pilates"),
    listSurfaceReviews({ surface: "HOME_HERO" }),
    listSurfaceReviews({ surface: "HOME_WALL" }),
    listMarqueeItems("HOME_HERO"),
    listValueProps(),
    listInstagramPhotos(),
    listPublishedArticles(3),
    getSiteSetting(),
    cachedListHiddenCategorySlugs(),
    cachedSitePhotos(),
    getSiteContentForRequest(),
  ]);
  // Figma draws two states of this row, "pickle ball" picked (758:2325) and
  // the second tab picked (758:2632). Each tab shows its own category's
  // products, never another category's under a picked tab.
  const allShopTabs: ShopTab[] = [
    {
      key: "pickleball",
      label: text["home.shop.tabPickleball"],
      mobileLabel: text["home.shop.tabPickleballPhone"],
      panel: (
        <ShopPanel
          products={(pickleballCollection?.products ?? []).slice(0, 3)}
          testimonial={heroTestimonial[0]}
          tilePhoto={photos["home.tile.pickleball"]}
          textAtTop
          fallback={{
            line: text["home.shop.tilePickleball"],
            href: "/collection/pickleball",
            cta: text["home.shop.tilePickleballButton"],
          }}
        />
      ),
    },
    {
      key: "pilates",
      label: text["home.shop.tabPilates"],
      panel: (
        <ShopPanel
          products={(pilatesCollection?.products ?? []).slice(0, 3)}
          testimonial={heroTestimonial[0]}
          tilePhoto={photos["home.tile.pilates"]}
          fallback={{
            line: text["home.shop.tilePilates"],
            href: "/collection/pilates",
            cta: text["home.shop.tilePilatesButton"],
          }}
        />
      ),
    },
  ];

  // Pre-order mode hides categories with nothing on pre-order.
  const shopTabs = allShopTabs.filter((tab) => !hiddenSlugs.includes(tab.key));

  const reviewProducts = [
    ...(pilatesCollection?.products ?? []),
    ...(pickleballCollection?.products ?? []),
  ].map((product) => ({ id: product.id, name: product.name }));

  return (
    <main>
      <SiteHeader />
      <HeroSection
        marqueeItems={heroMarqueeItems}
        photos={photos}
        text={text}
      />
      {/* Client feedback 2026-11-16: About right after the banners, then the
          products, then reviews, then the video. */}
      <AboutSection photo={photos["home.about"]} text={text} />
      {shopTabs.length ? (
        <ShopTabs
          tabs={shopTabs}
          kicker={text["home.shop.kicker"]}
          title={[text["home.shop.title1"], text["home.shop.title2"]]}
        />
      ) : null}
      <ReviewWall
        photos={[photos["reviews.photo1"], photos["reviews.photo2"]]}
        reviews={wallReviews}
        heading={
          <MoversHeading
            count={settings.moversCount}
            before={text["home.reviews.title1"]}
            after={text["home.reviews.title2"]}
          />
        }
        writeReview={
          <WriteReviewButton
            products={reviewProducts}
            className="bg-onwei-green text-onwei-blue"
          />
        }
      />
      <ShowcaseSection
        cover={photos["home.video"]}
        valueProps={valueProps}
        desktopVideoUrl={youtubeEmbedFromLink(settings.homeVideoDesktopUrl)}
        mobileVideoUrl={youtubeEmbedFromLink(settings.homeVideoMobileUrl)}
        text={text}
      />
      <JoinMovementSection
        title={text["home.join.title"]}
        body={[
          text["home.join.body1"],
          text["home.join.body2"],
          text["home.join.body3"],
        ]}
        buttonLabel={text["home.join.button"]}
        mobileButtonLabel={text["home.join.buttonPhone"]}
      />
      <JournalSection articles={articles} text={text} />
      <InstagramGrid
        photos={instagramPhotos}
        heading={text["home.instagram.handle"]}
        mobileHeading={text["home.instagram.handlePhone"]}
      />
      <SiteFooter homeHeading />
    </main>
  );
}
