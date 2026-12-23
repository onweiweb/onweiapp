import { WriteReviewButton } from "@/_components/WriteReviewButton";
import type { Metadata } from "next";
import { TrackView } from "@/_components/TrackView";
import { notFound, permanentRedirect } from "next/navigation";
import {
  findRedirect,
  formatCurrency,
  getProductDisplayPrices,
  getSiteSetting,
  getStoreSettings,
  summarizeReviews,
} from "@onwei/core";
import {
  cachedGetActiveProductBySlug as getActiveProductBySlug,
  cachedListSurfaceReviews as listSurfaceReviews,
  cachedListRelatedProducts as listRelatedProducts,
  cachedListComparableProducts as listComparableProducts,
  cachedListCompareSet as listCompareSet,
  cachedListFaqs as listFaqs,
  cachedListInstagramPhotos as listInstagramPhotos,
  cachedListAllActiveProductSlugsForSitemap as listAllActiveProductSlugs,
  cachedListValueProps as listValueProps,
  cachedListProductOffers as listProductOffers,
  cachedPreorderStatus,
} from "../../../lib/cachedCatalog";
import { buildProductMetadata } from "../../../lib/seo/metadata";
import { JsonLd } from "../../../lib/seo/jsonLd";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildProductJsonLd,
} from "../../../lib/seo/structuredData";
import { SiteHeader } from "@/_components/SiteHeader";
import { SiteFooter } from "@/_components/SiteFooter";
import { ProductVariantPicker } from "@/_components/ProductVariantPicker";
import { Accordion, AccordionItem } from "@/_components/Accordion";
import { PlayCharacteristics } from "@/_components/PlayCharacteristics";
import { ProductRating } from "@/_components/ProductRating";
import { HighlightTags } from "@/_components/HighlightTags";
import { ValueProps } from "@/_components/ValueProps";
import { ComparisonTable } from "@/_components/ComparisonTable";
import { ReviewList } from "@/_components/ReviewList";
import { RelatedProducts } from "@/_components/RelatedProducts";
import { FaqSection } from "@/_components/FaqSection";
import { InstagramGrid } from "@/_components/InstagramGrid";
import { ProductGallery } from "@/_components/ProductGallery";
import { ProductVariantProvider } from "@/_components/ProductVariantContext";
import { VariantPrice, type PriceBlock } from "@/_components/VariantPrice";
import { FeatureChips } from "@/_components/FeatureChips";
import { BulletText, PointsText } from "@/_components/PointsText";
import { TrustStrip } from "@/_components/TrustStrip";
import { MetaEvent } from "@/_components/MetaEvent";
import { metaProductData } from "@onwei/core/meta-shop";
import { ProductOffers } from "@/_components/ProductOffers";
import { PreorderOfferBox } from "@/_components/preorder/PreorderOfferBox";

// Client feedback 2026-12-09 (annotated screenshots, plus the mat content
// sheet) reworked the info panel: rating only with this product's own
// reviews, name then title line, price block (MRP, % off, Insider price),
// feature chips, Add to cart plus Pre-order now / Buy now, warranty line,
// pre-order line, score bars, then Description (bullets), Material and
// specs, Who it's for, Care, Shipping and returns. Below: trust strip,
// FAQs, "Find your wei" comparison, reviews, value props, related.
//
// Originally built from Figma (file kGG2vJdbqU6b1d1xmIhRwG, frame 759:2979 "PDP_draft
// 2", node 759:3025 "INFO.", plus the mobile info-panel mockup at node
// 759:3410 "Product info"). All sections below the gallery/info panel are
// now built and DB-backed: comparison table (759:3121), review wall
// (759:3207), related products (759:3267), FAQ accordion (759:3281), see
// each component's own file for the specific node and what was adapted vs.
// literal Figma copy. Two adaptations from the literal info-panel frames,
// noted rather than silent: (1) desktop's own ACCORDIONS node only groups
// content into DESCRIPTION/MATERIALS & CARE/SHIPPING, "who this is for"
// and "care" share the "Materials & care" item to match that 3-item list,
// rather than the mobile mockup's separate 5-item breakdown; (2) "Shipping
// & Returns" is static shared copy (it read as generic store policy in
// Figma, not product-specific), not a per-product field.
function chunkTags(tags: readonly string[], size: number) {
  const rows: string[][] = [];
  for (let index = 0; index < tags.length; index += size) {
    rows.push(tags.slice(index, index + size));
  }
  return rows;
}

// Built once per product and refreshed every minute (or on demand when staff
// edit the catalog), instead of rendering on every visit. A product added
// after the build is rendered on its first visit and cached from then on.
export const revalidate = 60;

export async function generateStaticParams() {
  const products = await listAllActiveProductSlugs();
  return products.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getActiveProductBySlug(slug);
  if (!product) return {};
  return buildProductMetadata(product);
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getActiveProductBySlug(slug);
  if (!product) {
    const toPath = await findRedirect(`/product/${slug}`);
    if (toPath) permanentRedirect(toPath);
    notFound();
  }

  const [
    reviews,
    relatedProducts,
    comparableSiblings,
    compareSet,
    faqs,
    valueProps,
    instagramPhotos,
    displayPrices,
    storeSettings,
    siteSetting,
    offers,
    preorderStatus,
  ] = await Promise.all([
    listSurfaceReviews({ surface: "PRODUCT_WALL", productId: product.id }),
    listRelatedProducts(product.id, 4),
    listComparableProducts(product.id, 2),
    listCompareSet(product.id, 3),
    listFaqs(product.id),
    listValueProps(),
    listInstagramPhotos(),
    getProductDisplayPrices({
      id: product.id,
      categoryId: product.category.id,
      variants: product.variants,
    }),
    getStoreSettings(),
    getSiteSetting(),
    // A failed read hides the row instead of breaking the page.
    listProductOffers(product.id, product.category.id).catch(() => []),
    cachedPreorderStatus().catch(() => null),
  ]);
  const pickBadgeLabel = siteSetting.pickBadgeLabel;
  // What Meta hears a product view is worth: the lowest price shown today.
  const sellingPrices = Object.values(displayPrices).map((p) => p.selling);
  const lowestSelling = sellingPrices.length ? Math.min(...sellingPrices) : 0;

  // The stars show only for this product's own reviews, not brand reviews
  // pinned to its wall.
  const ownReviews = reviews.filter((r) => r.productId === product.id);
  const reviewSummary = summarizeReviews(ownReviews);
  const money = (paise: number) =>
    formatCurrency(paise, "INR", "en-IN", { dropZeroPaise: true });
  const priceBlocks: Record<string, PriceBlock> = Object.fromEntries(
    Object.entries(displayPrices).map(([id, price]) => [
      id,
      {
        selling: money(price.selling),
        mrp: price.mrp ? money(price.mrp) : null,
        percentOff: price.percentOff,
        insider: price.insider < price.selling ? money(price.insider) : null,
        insiderPercent: price.insiderPercent,
        insiderNote: price.insiderNote,
        insiderPercentOff:
          price.insider < price.selling
            ? Math.round(
                ((Math.max(price.mrp ?? 0, price.selling) - price.insider) /
                  Math.max(price.mrp ?? 0, price.selling)) *
                  100,
              )
            : 0,
        fullPrice: money(Math.max(price.mrp ?? 0, price.selling)),
      },
    ]),
  );
  const leadImage = product.images[0] ?? null;
  // Today's price everywhere on the page (owner, 2026-12-23: prices must
  // match the cards, the bag and the comparison table).
  const formattedPrices = Object.fromEntries(
    product.variants.map((variant) => [
      variant.id,
      formatCurrency(
        displayPrices[variant.id]?.selling ?? variant.priceMinorUnits,
        "INR",
        "en-IN",
        { dropZeroPaise: true },
      ),
    ]),
  );
  const cheapest = product.variants
    .map((variant) => displayPrices[variant.id])
    .filter((price) => price !== undefined)
    .sort((a, b) => a.selling - b.selling)[0];

  const comparisonProducts =
    compareSet.length > 1
      ? compareSet
      : comparableSiblings.length > 0
        ? [
            {
              slug: product.slug,
              name: product.name,
              priceMinorUnits:
                cheapest?.selling ?? product.variants[0]?.priceMinorUnits ?? 0,
              mrpMinorUnits: cheapest?.mrp ?? null,
              imageUrl: leadImage?.url ?? null,
              specs: product.specs,
            },
            ...comparableSiblings,
          ]
        : [];

  const shippingLines = (product.shippingText ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);

  return (
    <main>
      <TrackView
        event="product_viewed"
        props={{
          product_id: product.id,
          product_slug: product.slug,
          category_slug: product.category.slug,
        }}
      />
      <MetaEvent
        event="ViewContent"
        params={metaProductData({
          id: product.id,
          name: product.name,
          price: lowestSelling,
        })}
        server={{ event: "ViewContent", productId: product.id }}
      />
      <JsonLd data={buildProductJsonLd(product, displayPrices)} />
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          {
            name: product.category.name,
            path: `/collection/${product.category.slug}`,
          },
          { name: product.name, path: `/product/${product.slug}` },
        ])}
      />
      {faqs.length > 0 ? <JsonLd data={buildFaqJsonLd(faqs)} /> : null}
      <SiteHeader />

      <section className="flex flex-col items-center bg-onwei-green px-6 pb-10 pt-14 desk:px-14 desk:pb-14 desk:pt-0">
        <div className="flex w-full max-w-[90rem] flex-col gap-8 desk:flex-row desk:items-start desk:gap-14">
          <ProductGallery
            images={product.images}
            productName={product.name}
            productSlug={product.slug}
            badge={product.onweiLoves ? pickBadgeLabel : null}
          />

          <ProductVariantProvider
            variants={product.variants}
            formattedPrices={formattedPrices}
          >
            <div className="flex w-full min-w-0 flex-col items-start gap-3 rounded-[1.875rem] bg-onwei-white px-6 py-8 desk:flex-1 desk:px-8 desk:py-12">
              {reviewSummary.count > 0 ? (
                <ProductRating summary={reviewSummary} starSize={11} />
              ) : null}

              <div className="flex w-full flex-col gap-1.5">
                <h1 className="font-display text-[2rem] font-bold uppercase leading-none text-onwei-blue desk:text-[2.5rem]">
                  {product.name}
                </h1>
                {product.subtitle ? (
                  <p className="font-grotesk text-[length:max(0.9375rem,12px)] text-onwei-blue/80">
                    {product.subtitle}
                  </p>
                ) : null}
              </div>

              <VariantPrice blocks={priceBlocks} />

              {/* Client's purple pre-order box (2026-12-22), in place of the
                  navy banner under the header. */}
              <PreorderOfferBox
                productId={product.id}
                initial={preorderStatus}
              />

              {/* Right under the price, where it's seen without scrolling
                  (owner, 2026-12-14). */}
              <ProductOffers offers={offers} productSlug={product.slug} />

              <FeatureChips chips={product.featureChips} />

              {/* Figma 759:3055: two tags per row. */}
              <div className="flex w-full flex-col gap-0.5">
                {chunkTags(product.highlightTags, 2).map((row) => (
                  <HighlightTags
                    key={row.join("|")}
                    tags={row}
                    className="desk:text-[0.75rem]"
                  />
                ))}
              </div>

              <ProductVariantPicker
                productId={product.id}
                full
                preorderNote={product.preorderNote}
                warrantyText={product.warrantyText}
                freeShippingOver={storeSettings.freeShippingThreshold}
              />

              <PlayCharacteristics
                ratings={product.ratings}
                note={product.ratingNote}
              />

              <Accordion>
                {product.description ? (
                  <AccordionItem title="Description" defaultOpen>
                    <BulletText text={product.description} />
                  </AccordionItem>
                ) : null}

                {product.specs.length > 0 || product.countryOfOrigin ? (
                  <AccordionItem title="Material and specs">
                    <dl className="flex flex-col gap-3">
                      {[
                        ...product.specs,
                        ...(product.countryOfOrigin &&
                        !product.specs.some((spec) =>
                          /country of origin/i.test(spec.label),
                        )
                          ? [
                              {
                                label: "Country of origin",
                                value: product.countryOfOrigin,
                              },
                            ]
                          : []),
                      ].map((spec, index) => (
                        <div
                          key={index}
                          className="grid gap-1 desk:grid-cols-[10rem_1fr] desk:gap-4"
                        >
                          <dt className="font-semibold">{spec.label}</dt>
                          <dd>{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </AccordionItem>
                ) : null}

                {product.whoThisIsFor ? (
                  <AccordionItem title="Who it's for">
                    <PointsText text={product.whoThisIsFor} />
                  </AccordionItem>
                ) : null}

                {product.careInstructions ? (
                  <AccordionItem title="Care">
                    <PointsText text={product.careInstructions} />
                  </AccordionItem>
                ) : null}

                <AccordionItem title="Shipping & returns">
                  {shippingLines.length > 0 ? (
                    <ul className="flex list-disc flex-col gap-2 pl-5">
                      {shippingLines.map((line, index) => (
                        <li key={index}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <>
                      <p>
                        We offer standard shipping on all orders. Once your
                        order is handed over to the carrier, delivery typically
                        takes 1-3 business days.
                      </p>
                      <p className="mt-3 font-semibold">Returns</p>
                      <p>
                        If you&apos;d like to return or exchange an item,
                        contact our support team and we&apos;ll guide you
                        through the return process. Once the returned item is
                        received and inspected, your refund will be processed.
                      </p>
                    </>
                  )}
                </AccordionItem>
              </Accordion>
            </div>
          </ProductVariantProvider>
        </div>
      </section>

      <TrustStrip
        heading={product.trust.heading}
        points={product.trust.points}
      />

      <FaqSection faqs={faqs} />

      <ComparisonTable
        products={comparisonProducts}
        currentSlug={product.slug}
        heading={compareSet.length > 1 ? "find your wei" : undefined}
      />

      {reviews.length > 0 ? (
        <ReviewList
          reviews={reviews}
          heading="What athletes are saying"
          analyticsSlug={product.slug}
          writeReview={
            <WriteReviewButton
              productId={product.id}
              className="bg-onwei-blue text-onwei-white desk:w-[13.9375rem]"
            />
          }
        />
      ) : null}

      <section className="flex flex-col items-center bg-onwei-green px-3 pb-24 pt-14 desk:px-14 desk:py-[4.5rem]">
        <div className="flex w-full max-w-[90rem] flex-col gap-6 desk:flex-row">
          <ValueProps items={valueProps} row />
        </div>
      </section>

      <RelatedProducts products={relatedProducts} />

      <InstagramGrid photos={instagramPhotos} />

      <SiteFooter />
    </main>
  );
}
