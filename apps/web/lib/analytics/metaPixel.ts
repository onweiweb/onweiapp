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
 * counts it once. Undefined when the visitor declined cookies: the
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

export type MetaServerCopy =
  | { event: "ViewContent"; productId: string }
  | { event: "InitiateCheckout" }
  | { event: "Search"; query: string };

/**
 * Sends a pixel event and asks our server to send Meta the same event (same
 * id) for events that have no request of their own: product view, start
 * checkout, search. Meta keeps one of the two. Nothing goes when the visitor
 * declined ad cookies. Never throws.
 */
export function metaTrackWithServer(
  copy: MetaServerCopy,
  params: Record<string, unknown>,
): void {
  const eventId = newMetaEventId();
  if (!eventId) return;
  metaTrack(copy.event, params, eventId);
  try {
    void fetch("/api/meta/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...copy, eventId }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Ads tracking must never break the page.
  }
}

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";

/**
 * After signing in mid-visit: hands the pixel the shopper's hashed details
 * (the onwei_mm cookie our session check just set) for advanced matching.
 */
export function metaRefreshMatch(): void {
  const send = fbq();
  if (!send || !/^\d{5,20}$/.test(PIXEL_ID) || !adsAllowed()) return;
  try {
    const raw = document.cookie.match(/(?:^|;\s*)onwei_mm=([^;]+)/)?.[1];
    if (!raw) return;
    const json = atob(
      decodeURIComponent(raw).replace(/-/g, "+").replace(/_/g, "/"),
    );
    send("init", PIXEL_ID, JSON.parse(json) as Record<string, string>);
  } catch {
    // Ads tracking must never break the page.
  }
}
