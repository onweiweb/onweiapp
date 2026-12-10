import { SquiggleLoader } from "./SquiggleLoader";

// Soft placeholders shaped like the content that is on its way, with the
// squiggle in the first one, so a page shows its layout straight away and
// nothing jumps when the real content arrives (owner, 2026-12-10).
export function LoadingCard({
  className = "",
  lines = 3,
  squiggle = false,
}: {
  className?: string;
  lines?: number;
  squiggle?: boolean;
}) {
  return (
    <div
      aria-hidden={!squiggle}
      className={`flex flex-col gap-3 rounded-[1.5rem] bg-onwei-white/70 p-6 ${className}`}
    >
      {squiggle ? (
        <SquiggleLoader size="sm" label="Loading" className="mb-1" />
      ) : null}
      {Array.from({ length: lines }, (_, i) => (
        <span
          key={i}
          className="block h-3 animate-pulse rounded-full bg-onwei-blue/10 motion-reduce:animate-none"
          style={{ width: `${[70, 90, 55, 80][i % 4]}%` }}
        />
      ))}
    </div>
  );
}

/** A heading-sized bar, for the page title while the page loads. */
export function LoadingTitle({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block h-[2.5rem] w-[14rem] animate-pulse rounded-[0.75rem] bg-onwei-blue/10 motion-reduce:animate-none ${className}`}
    />
  );
}
