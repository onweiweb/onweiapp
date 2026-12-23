import type { Metadata } from "next";
import { searchProducts } from "@onwei/core";
import { SiteHeader } from "@/_components/SiteHeader";
import { SiteFooter } from "@/_components/SiteFooter";
import { ProductCard } from "@/_components/ProductCard";
import { MetaEvent } from "@/_components/MetaEvent";

// Product search from the header magnifier (client feedback 2026-12-09,
// products only). A plain GET form, so results work without JavaScript and
// can be shared as a link. With no exact match it shows the closest products
// (spaces, hyphens and small typos forgiven), labelled as such.
export const metadata: Metadata = {
  title: "Search",
  robots: { index: false },
  alternates: { canonical: "/search" },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 80) ?? "";
  const { products: results, closest } = query
    ? await searchProducts(query)
    : { products: [], closest: false };

  return (
    <main className="bg-onwei-white">
      <SiteHeader />
      {query ? (
        <MetaEvent
          event="Search"
          params={{
            search_string: query,
            content_type: "product",
            content_ids: results.map((r) => r.id),
          }}
          server={{ event: "Search", query }}
        />
      ) : null}
      <section className="flex flex-col items-center px-6 pb-24 pt-10 desk:px-14 desk:pt-14">
        <div className="flex w-full max-w-[90rem] flex-col gap-8">
          {/* The search box lives in the header (owner, 2026-12-10); this
              page shows the results, plus a box when opened without a word. */}
          <h1 className="font-display text-[2rem] font-bold uppercase leading-[0.9] text-onwei-blue desk:text-display-md">
            {query ? `“${query}”` : "Search"}
          </h1>
          {query ? (
            <p className="-mt-4 font-grotesk text-onwei-blue">
              {results.length === 0
                ? "Nothing matches. Try another word, like mat or paddle."
                : closest
                  ? `No exact match. ${results.length === 1 ? "Closest match" : "Closest matches"}:`
                  : `${results.length} ${results.length === 1 ? "product" : "products"}`}
            </p>
          ) : (
            <form
              action="/search"
              method="get"
              role="search"
              className="flex w-full max-w-[40rem] gap-2"
            >
              <label htmlFor="search-q" className="sr-only">
                Search products
              </label>
              <input
                id="search-q"
                name="q"
                type="search"
                placeholder="Search products, e.g. yoga mat"
                maxLength={80}
                required
                autoFocus
                className="min-w-0 flex-1 rounded-full border border-onwei-blue bg-transparent px-5 py-3 font-grotesk text-[length:max(1rem,16px)] text-onwei-blue placeholder:text-onwei-blue/50"
              />
              <button
                type="submit"
                className="rounded-full bg-onwei-blue px-6 py-3 font-grotesk text-label uppercase text-onwei-beige"
              >
                Search
              </button>
            </form>
          )}

          {results.length > 0 ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 desk:grid-cols-4 desk:gap-x-8">
              {results.map((product) => (
                <ProductCard key={product.id} product={product} fluid />
              ))}
            </div>
          ) : null}
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
