import { unstable_cache } from "next/cache";
import {
  getActiveProductBySlug,
  getLegalPage,
  getPublishedArticleBySlug,
  listActiveCategories,
  listActiveProductsByCategorySlug,
  listAllActiveProductSlugsForSitemap,
  listApprovedReviews,
  listCategoryComparison,
  listComparableProducts,
  listCompareSet,
  listFaqs,
  listHiddenCategorySlugs,
  listInstagramPhotos,
  listMarqueeItems,
  listPublishedArticles,
  listPublishedArticlesPage,
  listRelatedProducts,
  listSurfaceReviews,
  listValueProps,
  getPreorderPublicStatus,
  getSitePhotos,
  listProductOffers,
  type PreorderPublicStatus,
} from "@onwei/core";

// Homepage/Collection/PDP call these directly with no cache config at all,
// so Next's default full-route cache renders them once at build/first-visit
// and serves that snapshot forever, an admin catalog/content edit never
// shows up on the live site without a redeploy. Wrapping each read in
// unstable_cache gives it a bounded staleness window instead: repeat
// requests within REVALIDATE_SECONDS are served from Next's data cache
// (no DB round trip), and edits appear within that window rather than
// never. Not real-time, same tradeoff already made for /waitlist's own
// 30s window (apps/web/app/ontheway/page.tsx).
const REVALIDATE_SECONDS = 60;
const TAGS = ["catalog"];

export const cachedGetActiveProductBySlug = unstable_cache(
  getActiveProductBySlug,
  ["catalog:getActiveProductBySlug"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListActiveCategories = unstable_cache(
  listActiveCategories,
  ["catalog:listActiveCategories"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListActiveProductsByCategorySlug = unstable_cache(
  listActiveProductsByCategorySlug,
  ["catalog:listActiveProductsByCategorySlug"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListComparableProducts = unstable_cache(
  listComparableProducts,
  ["catalog:listComparableProducts"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListCompareSet = unstable_cache(
  listCompareSet,
  ["catalog:listCompareSet"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListCategoryComparison = unstable_cache(
  listCategoryComparison,
  ["catalog:listCategoryComparison"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListApprovedReviews = unstable_cache(
  listApprovedReviews,
  ["catalog:listApprovedReviews"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListFaqs = unstable_cache(listFaqs, ["catalog:listFaqs"], {
  revalidate: REVALIDATE_SECONDS,
  tags: TAGS,
});

export const cachedListInstagramPhotos = unstable_cache(
  listInstagramPhotos,
  ["catalog:listInstagramPhotos"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListMarqueeItems = unstable_cache(
  listMarqueeItems,
  ["catalog:listMarqueeItems"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListRelatedProducts = unstable_cache(
  listRelatedProducts,
  ["catalog:listRelatedProducts"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListSurfaceReviews = unstable_cache(
  listSurfaceReviews,
  ["catalog:listSurfaceReviews"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListValueProps = unstable_cache(
  listValueProps,
  ["catalog:listValueProps"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

// Used by app/sitemap.ts, same 60s/"catalog" cache as everything else here
// rather than inventing a separate lifetime, so it gets the same on-demand
// revalidation for free on a product edit/slug change/archive.
export const cachedListAllActiveProductSlugsForSitemap = unstable_cache(
  listAllActiveProductSlugsForSitemap,
  ["catalog:listAllActiveProductSlugsForSitemap"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListPublishedArticles = unstable_cache(
  listPublishedArticles,
  ["catalog:listPublishedArticles"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListPublishedArticlesPage = unstable_cache(
  listPublishedArticlesPage,
  ["catalog:listPublishedArticlesPage"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedGetPublishedArticleBySlug = unstable_cache(
  getPublishedArticleBySlug,
  ["catalog:getPublishedArticleBySlug"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedGetLegalPage = unstable_cache(
  getLegalPage,
  ["catalog:getLegalPage"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

export const cachedListHiddenCategorySlugs = unstable_cache(
  listHiddenCategorySlugs,
  ["catalog:listHiddenCategorySlugs"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

// The pre-order banner's answer, read on the server so the banner is in the
// first paint instead of popping in (and pushing the page down) after the
// browser asks /api/preorder/status (owner, 2026-12-10). Sent through JSON so
// it has the same shape the browser gets from that route.
export const cachedPreorderStatus = unstable_cache(
  async (): Promise<PreorderPublicStatus> =>
    JSON.parse(
      JSON.stringify(await getPreorderPublicStatus()),
    ) as PreorderPublicStatus,
  ["catalog:preorderPublicStatus"],
  { revalidate: 30, tags: TAGS },
);

// Photos staff replaced in admin (Site photos); originals when none. Saving
// in admin revalidates the "catalog" tag, so changes show within seconds.
export const cachedSitePhotos = unstable_cache(
  getSitePhotos,
  ["catalog:sitePhotos"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);

// The product page's Offers & gifts row: same 60s window and "catalog" tag,
// so saving a coupon in admin refreshes it straight away.
export const cachedListProductOffers = unstable_cache(
  (productId: string, categoryId: string) =>
    listProductOffers({ id: productId, categoryId }),
  ["catalog:listProductOffers"],
  { revalidate: REVALIDATE_SECONDS, tags: TAGS },
);
