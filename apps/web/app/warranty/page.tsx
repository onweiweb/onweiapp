import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cachedGetLegalPage as getLegalPage } from "../../lib/cachedCatalog";
import { LegalPageView } from "@/_components/LegalPageView";
import {
  ensureLegalPages,
  getLegalPage as readLegalPage,
  listWarrantyProducts,
} from "@onwei/core";
import { WarrantyClaimForm } from "./WarrantyClaimForm";

// Linked from "See what's covered" on product pages. Same reasoning as
// about/page.tsx: the chrome depends on siteMode, so the
// page needs a revalidate window to pick up an admin flipping it.
// Hourly safety net only: every admin save refreshes this page at once
// (CONTENT_PAGES in app/api/revalidate/route.ts). No prices or stock here.
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getLegalPage("warranty");
  return {
    title: page?.title ?? "Warranty",
    description: "What the Onwei warranty covers and how to make a claim.",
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
  const products = await listWarrantyProducts();
  return (
    <LegalPageView page={page}>
      <section
        id="claim"
        className="flex scroll-mt-24 flex-col gap-5 rounded-[1.875rem] bg-onwei-green px-6 py-8 desk:px-10"
      >
        <h2 className="font-display text-[1.5rem] font-bold uppercase leading-[1] text-onwei-blue">
          Make a warranty claim
        </h2>
        <WarrantyClaimForm products={products} />
      </section>
    </LegalPageView>
  );
}
