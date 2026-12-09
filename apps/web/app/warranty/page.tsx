import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cachedGetLegalPage as getLegalPage } from "../../lib/cachedCatalog";
import { LegalPageView } from "@/_components/LegalPageView";
import { ensureLegalPages, getLegalPage as readLegalPage } from "@onwei/core";

// Linked from "See what's covered" on product pages. Same reasoning as
// about/page.tsx: the chrome depends on siteMode, so the
// page needs a revalidate window to pick up an admin flipping it.
export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getLegalPage("warranty");
  return {
    title: page?.title ?? "Warranty",
    description: "What the Onwei warranty covers and how to claim it.",
    alternates: { canonical: "/warranty" },
  };
}

export default async function LegalPage() {
  let page = await getLegalPage("warranty");
  if (!page) {
    // First visit on a database that has no Warranty page yet: create the
    // starting text (a no-op once it exists), then read it fresh.
    await ensureLegalPages();
    page = await readLegalPage("warranty");
  }
  if (!page) notFound();
  return <LegalPageView page={page} />;
}
