import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cachedGetLegalPage as getLegalPage } from "../../lib/cachedCatalog";
import { LegalPageView } from "@/_components/LegalPageView";
import { ensureLegalPages, getLegalPage as readLegalPage } from "@onwei/core";

// Linked from the footer's Return Policy. Same reasoning as
// about/page.tsx: the chrome depends on siteMode, so the
// page needs a revalidate window to pick up an admin flipping it.
// Hourly safety net only: every admin save refreshes this page at once
// (CONTENT_PAGES in app/api/revalidate/route.ts). No prices or stock here.
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getLegalPage("refunds");
  return {
    title: page?.title ?? "Shipping, Cancellation and Refunds",
    description:
      "How Onwei ships, and how cancellations, returns and refunds work.",
    alternates: { canonical: "/refunds" },
  };
}

export default async function LegalPage() {
  let page = await getLegalPage("refunds");
  if (!page) {
    // First visit on a database that has no Refunds page yet: create the
    // starting text (a no-op once it exists), then read it fresh.
    await ensureLegalPages();
    page = await readLegalPage("refunds");
  }
  if (!page) notFound();
  return <LegalPageView page={page} />;
}
