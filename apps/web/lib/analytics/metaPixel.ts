// Meta (Facebook) pixel helpers. Loaded by MetaPixel in the root layout only
// when NEXT_PUBLIC_META_PIXEL_ID is set; every call here is a safe no-op
// otherwise, so forms can always call it.

import { adsAllowed } from "./consent";

type Fbq = (...args: unknown[]) => void;

function fbq(): Fbq | null {
  if (typeof window === "undefined") return null;
  const fn = (window as unknown as { fbq?: Fbq }).fbq;
  return typeof fn === "function" ? fn : null;
}

/**
 * A fresh id shared by the browser event and our server's copy, so Meta
 * counts it once. Undefined when the visitor hasn't accepted cookies: the
 * server only tells Meta about a signup when it gets an id.
 */
export function newMetaEventId(): string | undefined {
  if (!adsAllowed()) return undefined;
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

/** Sends one standard event (e.g. "Lead"). Never throws. */
export function metaTrack(
  event: string,
  params: Record<string, unknown> = {},
  eventId?: string,
): void {
  const send = fbq();
  if (!send) return;
  try {
    if (eventId) send("track", event, params, { eventID: eventId });
    else send("track", event, params);
  } catch {
    // Ads tracking must never break the page.
  }
}
