"use client";

import { useEffect } from "react";
import {
  metaTrack,
  metaTrackWithServer,
  type MetaServerCopy,
} from "../../lib/analytics/metaPixel";
import { adsAllowed } from "../../lib/analytics/consent";

// Sends one Meta pixel event when this renders, from a server page (owner,
// 2026-12-11): ViewContent on product pages, Purchase on the order page.
// `once` keeps it to one send per tab (a refresh doesn't repeat a Purchase).
// `server` also has our server send Meta the same event (product view,
// search), for when the browser's copy is blocked.
// Nothing is sent when the visitor declined ad cookies.
export function MetaEvent({
  event,
  params,
  eventId,
  once,
  server,
}: {
  event: string;
  params: Record<string, unknown>;
  eventId?: string;
  once?: string;
  server?: MetaServerCopy;
}) {
  const key = JSON.stringify([event, params, eventId]);
  useEffect(() => {
    if (!adsAllowed()) return;
    const storageKey = once ? `onwei-meta-${once}` : null;
    try {
      if (storageKey && sessionStorage.getItem(storageKey)) return;
    } catch {
      // Storage blocked: send it anyway.
    }
    // A moment for the pixel to load.
    const id = window.setTimeout(() => {
      if (server) metaTrackWithServer(server, params);
      else metaTrack(event, params, eventId);
      try {
        if (storageKey) sessionStorage.setItem(storageKey, "1");
      } catch {
        // Nothing to remember.
      }
    }, 600);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
