import type { Metadata } from "next";
import { SiteHeader } from "@/_components/SiteHeader";
import { SiteFooter } from "@/_components/SiteFooter";
import { FaqSection } from "@/_components/FaqSection";
import { JsonLd } from "../../lib/seo/jsonLd";
import { buildFaqJsonLd } from "../../lib/seo/structuredData";
import { cachedListFaqs as listFaqs } from "../../lib/cachedCatalog";

export const metadata: Metadata = {
  title: "FAQs",
  description:
    "Answers to common questions about Onwei orders, pre-orders, delivery, returns and products.",
  alternates: { canonical: "/faqs" },
};

// Hourly safety net only: every admin save refreshes this page at once
// (CONTENT_PAGES in app/api/revalidate/route.ts).
export const revalidate = 3600;

// Where the product page's FAQ "view all" goes (owner, 2026-12-23: it pointed
// at a homepage section that doesn't exist). No Figma frame: the site header,
// the product page's FAQ band with every general FAQ (admin FAQs with no
// product), and the footer, the same reuse approach as /insiders (approved).
export default async function FaqsPage() {
  const faqs = await listFaqs();
  return (
    <main className="flex flex-col bg-onwei-purple">
      <SiteHeader />
      {faqs.length > 0 ? <JsonLd data={buildFaqJsonLd(faqs)} /> : null}
      {faqs.length > 0 ? (
        <FaqSection faqs={faqs} page />
      ) : (
        <section className="flex flex-col items-center px-6 py-24 text-onwei-white">
          <h1 className="font-display text-[2.5rem] font-bold uppercase leading-[0.9] desk:text-display-md">
            frequently asked questions
          </h1>
          <p className="mt-6 font-grotesk">
            Questions coming soon. Write to us from the Contact page meanwhile.
          </p>
        </section>
      )}
      <SiteFooter />
    </main>
  );
}
