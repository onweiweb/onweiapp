import type { MetadataRoute } from "next";
import { getSiteSetting } from "@onwei/core";
import {
  cachedListActiveCategories as listActiveCategories,
  cachedListAllActiveProductSlugsForSitemap as listAllActiveProductSlugsForSitemap,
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

  const [categories, products] = await Promise.all([
    listActiveCategories(),
    listAllActiveProductSlugsForSitemap(),
  ]);

  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/journal`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${SITE_URL}/insiders`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/warranty`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/refunds`, changeFrequency: "yearly", priority: 0.2 },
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
  ];
}
