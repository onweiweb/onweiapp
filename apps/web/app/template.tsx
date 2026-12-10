// Re-mounts on every page change, so each new page fades in (220ms, opacity
// only) instead of popping in (owner, 2026-12-10). See .page-in in globals.css.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
