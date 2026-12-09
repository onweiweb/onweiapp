import Link from "next/link";

// Header search (client feedback 2026-12-09, products only): a magnifier
// that opens the /search page. Drawn inline so it takes the header colour.
export function SearchLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/search"
      aria-label="Search products"
      className={`relative block after:absolute after:-inset-3 after:content-[''] ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="size-full"
        aria-hidden
      >
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.5 15.5 5 5" />
      </svg>
    </Link>
  );
}
