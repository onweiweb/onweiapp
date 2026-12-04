"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { metaTrack } from "../../lib/analytics/metaPixel";
import { CONSENT_EVENT, adsAllowed } from "../../lib/analytics/consent";

// Digits only, so nothing else can end up in the inline script.
const RAW_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";
const PIXEL_ID = /^\d{5,20}$/.test(RAW_ID) ? RAW_ID : null;

// Meta's standard loader (queues calls until fbevents.js arrives), then the
// first page view.
const snippet = (id: string) =>
  `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${id}');fbq('track','PageView');`;

/**
 * Meta pixel for ads, on for every visitor unless they tap Decline on the
 * cookie bar (owner, 2026-12-04). The snippet sends the first PageView; Next changes pages
 * without a reload, so later route changes are sent by hand. Declining
 * mid-visit revokes Meta's consent for the rest of the visit.
 */
export function MetaPixel() {
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    const sync = () => {
      const ok = adsAllowed();
      setAllowed((was) => was || ok);
      const fbq = (window as unknown as { fbq?: (...a: unknown[]) => void })
        .fbq;
      fbq?.("consent", ok ? "grant" : "revoke");
    };
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (adsAllowed()) metaTrack("PageView");
  }, [pathname]);

  if (!PIXEL_ID || !allowed) return null;
  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {snippet(PIXEL_ID)}
    </Script>
  );
}
