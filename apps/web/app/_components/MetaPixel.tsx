"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { metaTrack } from "../../lib/analytics/metaPixel";
import { CONSENT_EVENT, adsAllowed } from "../../lib/analytics/consent";

/**
 * Pixel upkeep while the visitor moves around: Next changes pages without a
 * reload, so later page views are sent by hand. Declining mid-visit revokes
 * Meta's consent for the rest of the visit; accepting after a decline starts
 * the pixel.
 */
export function MetaPixel() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const ok = adsAllowed();
      const w = window as unknown as {
        fbq?: (...a: unknown[]) => void;
        __onweiPixelStart?: () => void;
      };
      if (ok && !w.fbq) {
        w.__onweiPixelStart?.();
        return;
      }
      w.fbq?.("consent", ok ? "grant" : "revoke");
    };
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  useEffect(() => {
    // The loader in <head> sent the first page's view. Send one per new
    // address only (effects can run twice for the same page).
    if (lastPath.current === null) {
      lastPath.current = pathname;
      return;
    }
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (adsAllowed()) metaTrack("PageView");
  }, [pathname]);

  return null;
}
