import posthog from "posthog-js";
import type { AnalyticsEventName, AnalyticsEvents } from "./events";

let ready = false;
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

export function markAnalyticsReady() {
  ready = true;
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
  if (ready) send(event, props, options);
  else if (early.length < EARLY_MAX) early.push([event, props, options]);
}
