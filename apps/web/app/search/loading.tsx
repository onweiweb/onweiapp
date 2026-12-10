import { SiteHeader } from "@/_components/SiteHeader";
import { SquiggleLoader } from "@/_components/SquiggleLoader";

export default function SearchLoading() {
  return (
    <main className="bg-onwei-white">
      <SiteHeader />
      <section className="flex min-h-[60vh] items-center justify-center px-6">
        <SquiggleLoader size="lg" label="Searching" />
      </section>
    </main>
  );
}
