import posthog from "posthog-js";
import type { AnalyticsEventName, AnalyticsEvents } from "./events";

let ready = false;
// Events sent before analytics finished starting (it boots after the first
// paint), sent once it's ready. Capped so a page without analytics never
// grows it.
const early: [string, object][] = [];
const EARLY_MAX = 20;

function send(event: string, props: object) {
  try {
    posthog.capture(event, props);
  } catch {
    // Analytics must never break the page.
  }
}

export function markAnalyticsReady() {
  ready = true;
  for (const [event, props] of early.splice(0)) send(event, props);
}

/** Sends one event. Held until analytics is set up, so it is always safe to call. */
export function track<E extends AnalyticsEventName>(
  event: E,
  props: AnalyticsEvents[E],
) {
  if (ready) send(event, props);
  else if (early.length < EARLY_MAX) early.push([event, props]);
}
