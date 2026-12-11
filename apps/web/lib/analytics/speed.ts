// Speed reports from real visitors (owner, 2026-12-11: signed-in shoppers on
// phones saw pages take 30s+ that lab tests never reproduce). Only slow
// cases are sent, so normal visits add no events.

/** Anything slower than this is reported. */
export const SLOW_MS = 3000;

/** The browser's guess at the connection, "unknown" where it can't tell. */
export function connectionType(): string {
  const connection = (
    navigator as Navigator & { connection?: { effectiveType?: string } }
  ).connection;
  return connection?.effectiveType ?? "unknown";
}
