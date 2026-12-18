// Server component (no "use client"): the pixel's loader goes straight into
// the root layout's <head>.

// Digits only, so nothing else can end up in the inline script.
const RAW_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";
const PIXEL_ID = /^\d{5,20}$/.test(RAW_ID) ? RAW_ID : null;

/**
 * Meta's standard loader, run from the page's <head> (MetaPixelHead) so the
 * pixel starts before the page is interactive (2026-12-18: loading Meta's
 * script 3s after the page dropped landing page views against link clicks,
 * so it was put back; it costs early taps on slow phones up to about 1s): on slow phones and inside
 * Instagram's browser a later start lost visitors who left in the first
 * seconds ("landing page views" well below link clicks). Skipped when the
 * visitor tapped Decline. Signed-in shoppers' hashed details (our onwei_mm
 * cookie, set by /api/auth/session) go into init for advanced matching.
 */
const loader = (id: string) =>
  `window.__onweiPixelStart=function(){if(window.fbq)return;!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');var m={};try{var c=document.cookie.match(/(?:^|;\\s*)onwei_mm=([^;]+)/);if(c){m=JSON.parse(atob(decodeURIComponent(c[1]).replace(/-/g,'+').replace(/_/g,'/')))}}catch(x){m={}}fbq('init','${id}',m);fbq('track','PageView')};if(!/(?:^|;\\s*)onwei_cookie_choice=denied/.test(document.cookie))window.__onweiPixelStart();`;

/** The pixel's loader, for the root layout's <head>. */
export function MetaPixelHead() {
  if (!PIXEL_ID) return null;
  return <script dangerouslySetInnerHTML={{ __html: loader(PIXEL_ID) }} />;
}
