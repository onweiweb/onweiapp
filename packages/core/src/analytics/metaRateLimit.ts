import { createLazyLimiter } from "../rateLimit/lazyLimiter";

// The storefront's ad-event beacon (product views, start checkout, search):
// 120 a minute per IP is far above one shopper, even on a shared mobile IP,
// and stops a script from flooding Meta with fake events in our name.
const limiter = createLazyLimiter({
  limit: 120,
  window: "1 m",
  prefix: "meta-event",
});

export async function checkMetaEventRateLimit(
  identifier: string,
): Promise<{ allowed: boolean }> {
  return { allowed: await limiter.check(identifier) };
}

// Test-only: resets the cached limiter so tests can flip env vars.
export function _resetMetaEventRateLimiterForTests(): void {
  limiter.reset();
}
