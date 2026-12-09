import { createLazyLimiter } from "../rateLimit/lazyLimiter";

// Public footer form with no other gate: 30 per 10 minutes per IP, since
// many real people can share one mobile-network or office IP. Still blunts
// scripted list-stuffing.
const limiter = createLazyLimiter({
  limit: 30,
  window: "10 m",
  prefix: "newsletter",
});

export async function checkNewsletterRateLimit(
  identifier: string,
): Promise<{ allowed: boolean }> {
  return { allowed: await limiter.check(identifier) };
}

// Test-only: resets the cached limiter so tests can flip env vars between
// cases.
export function _resetNewsletterRateLimiterForTests(): void {
  limiter.reset();
}
