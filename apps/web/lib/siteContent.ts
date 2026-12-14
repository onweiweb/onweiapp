import { cache } from "react";
import { draftMode } from "next/headers";
import { unstable_cache } from "next/cache";
import { getSiteContent, type SiteContent } from "@onwei/core";

// Words, menu order and section order staff set in admin (Website content >
// Site text). Publish in admin pings /api/revalidate ("catalog" tag), so a
// change shows within seconds. The hourly timer is only a fallback if that
// ping fails; it is an hour on purpose so this cache never makes a page
// rebuild more often than it did before (pages take the shortest timer of
// the caches they read, and content pages are hourly to keep Vercel costs
// down).
const cachedPublished = unstable_cache(
  () => getSiteContent(),
  ["catalog:siteContent"],
  { revalidate: 3600, tags: ["catalog"] },
);

/**
 * The words for this request. Shoppers get the published words. Staff in
 * preview (Next draft mode, switched on only by a signed link from admin)
 * get unpublished drafts too. One read per request however many components
 * ask.
 */
export const getSiteContentForRequest = cache(
  async (): Promise<SiteContent> => {
    const { isEnabled } = await draftMode();
    return isEnabled ? getSiteContent({ draft: true }) : cachedPublished();
  },
);

/** Just the words. */
export async function getSiteText() {
  return (await getSiteContentForRequest()).text;
}
