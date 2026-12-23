import type { MetadataRoute } from "next";
import { getSiteSetting } from "@onwei/core";
import {
  cachedListActiveCategories as listActiveCategories,
  cachedListAllActiveProductSlugsForSitemap as listAllActiveProductSlugsForSitemap,
  cachedListPublishedArticles as listPublishedArticles,
} from "../lib/cachedCatalog";
import { SITE_URL } from "../lib/seo/siteUrl";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { siteMode, showBlogOnWaitlist } = await getSiteSetting();

  if (siteMode === "WAITLIST") {
    // Matches proxy.ts's own allowlist: /ontheway plus the two legal
    // pages are the only routes a crawler can reach right now.
    return [
      { url: `${SITE_URL}/ontheway`, changeFrequency: "daily" },
      ...(showBlogOnWaitlist
        ? [
            {
              url: `${SITE_URL}/journal`,
              changeFrequency: "weekly" as const,
              priority: 0.5,
            },
          ]
        : []),
      { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
      { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    ];
  }

  const [categories, products, articles] = await Promise.all([
    listActiveCategories(),
    listAllActiveProductSlugsForSitemap(),
    listPublishedArticles(),
  ]);

  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/faqs`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/journal`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${SITE_URL}/insiders`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/warranty`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/refunds`, changeFrequency: "yearly", priority: 0.2 },
    // Shop all is a page of its own, not a category row.
    {
      url: `${SITE_URL}/collection/all`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...categories.map((category) => ({
      url: `${SITE_URL}/collection/${category.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...products.map((product) => ({
      url: `${SITE_URL}/product/${product.slug}`,
      lastModified: product.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    // Blog posts: the pages most likely to be found through Google.
    ...articles.map((article) => ({
      url: `${SITE_URL}/journal/${article.slug}`,
      ...(article.publishedAt
        ? { lastModified: new Date(article.publishedAt) }
        : {}),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
