import { createLazyLimiter } from "../rateLimit/lazyLimiter";

// 30 submissions per 10 minutes per IP. Indian mobile networks, offices and
// colleges put many people behind one IP, and 5 blocked real signups during
// ad pushes. Still blunts scripted spam (each signup sends an email and a
// WhatsApp, so do not raise this without a stronger bot check).
const limiter = createLazyLimiter({
  limit: 30,
  window: "10 m",
  prefix: "waitlist",
});

export async function checkWaitlistRateLimit(
  identifier: string,
): Promise<{ allowed: boolean }> {
  return { allowed: await limiter.check(identifier) };
}

// Test-only: resets the cached limiter so tests can flip env vars between
// cases.
export function _resetWaitlistRateLimiterForTests(): void {
  limiter.reset();
}
