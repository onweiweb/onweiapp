import type { AnalyticsEventName, AnalyticsEvents } from "./events";

// Only the type: the PostHog library itself is loaded later by
// AnalyticsProvider and handed over in markAnalyticsReady. Importing it here
// put about 100KB in every page's first download, so phones could not tap
// anything for seconds (2026-12-16).
type Client = Pick<(typeof import("posthog-js"))["default"], "capture">;

let client: Client | null = null;
// Events sent before analytics finished starting (it boots after the first
// paint), sent once it's ready. Capped so a page without analytics never
// grows it.
const early: [string, object, TrackOptions][] = [];
const EARLY_MAX = 20;

export interface TrackOptions {
  /**
   * Send now as a beacon instead of waiting for the next batch, for reports
   * made just before the page unloads (a full page load follows).
   */
  beforeUnload?: boolean;
}

function send(event: string, props: object, options: TrackOptions = {}) {
  const posthog = client;
  if (!posthog) return;
  try {
    if (options.beforeUnload) {
      posthog.capture(event, props, {
        send_instantly: true,
        transport: "sendBeacon",
      });
    } else {
      posthog.capture(event, props);
    }
  } catch {
    // Analytics must never break the page.
  }
}

export function markAnalyticsReady(posthog: Client) {
  client = posthog;
  for (const [event, props, options] of early.splice(0)) {
    send(event, props, options);
  }
}

/** Sends one event. Held until analytics is set up, so it is always safe to call. */
export function track<E extends AnalyticsEventName>(
  event: E,
  props: AnalyticsEvents[E],
  options: TrackOptions = {},
) {
  if (client) send(event, props, options);
  else if (early.length < EARLY_MAX) early.push([event, props, options]);
}
