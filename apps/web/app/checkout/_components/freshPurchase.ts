/** How long after payment the thank-you page still reports the sale. */
export const PURCHASE_REPORT_WINDOW_MS = 60 * 60 * 1000;

/**
 * Whether the thank-you page may tell PostHog and Meta "paid". Shoppers
 * reopen it days later (a tab the phone reloads), and each reopening counted
 * as another sale (owner, 2026-12-21). Checked on the server, so a wrong
 * clock on the phone can't drop a real sale. Plain module: a "use client"
 * module's functions can't be called from the page.
 */
export function isFreshPurchase(
  order: { paidAt: Date | null; placedAt: Date },
  now: Date = new Date(),
): boolean {
  // Cash on delivery has no payment yet: it counts from when it was placed.
  const at = order.paidAt ?? order.placedAt;
  return now.getTime() - at.getTime() < PURCHASE_REPORT_WINDOW_MS;
}
