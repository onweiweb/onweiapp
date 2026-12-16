// Server component (no "use client"): the pixel's loader goes straight into
// the root layout's <head>.

// Digits only, so nothing else can end up in the inline script.
const RAW_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";
const PIXEL_ID = /^\d{5,20}$/.test(RAW_ID) ? RAW_ID : null;

/**
 * Meta's standard loader, run from the page's <head> (MetaPixelHead). The
 * `fbq` stand-in, init and PageView happen at once, so every event is kept
 * in Meta's queue from the first moment (2026-12-16: a later start lost
 * visitors who left in the first seconds). Meta's own script (about 940KB)
 * is fetched later (owner, 2026-12-17): 3 seconds after the page has
 * loaded, when the phone is idle. Starting at once doubled how long phones
 * were blocked in the first seconds, and taps then waited (lab: up to 1.9s
 * on a slowed Pixel 7). It is never fetched on a tap, which would put its
 * work in the middle of a page change. The queued events go out when it
 * arrives. Skipped when the visitor tapped Decline. Signed-in shoppers'
 * hashed details (our onwei_mm cookie, set by /api/auth/session) go into
 * init for advanced matching.
 */
const LOAD_AFTER_MS = 3000;
const loader = (id: string) =>
  `window.__onweiPixelStart=function(){if(window.fbq)return;!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];var go=function(){if(f.__onweiPixelLoaded)return;f.__onweiPixelLoaded=1;t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)};var later=function(){setTimeout(function(){f.requestIdleCallback?f.requestIdleCallback(go,{timeout:2000}):go()},${LOAD_AFTER_MS})};b.readyState==='complete'?later():f.addEventListener('load',later,{once:!0})}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');var m={};try{var c=document.cookie.match(/(?:^|;\\s*)onwei_mm=([^;]+)/);if(c){m=JSON.parse(atob(decodeURIComponent(c[1]).replace(/-/g,'+').replace(/_/g,'/')))}}catch(x){m={}}fbq('init','${id}',m);fbq('track','PageView')};if(!/(?:^|;\\s*)onwei_cookie_choice=denied/.test(document.cookie))window.__onweiPixelStart();`;

/** The pixel's loader, for the root layout's <head>. */
export function MetaPixelHead() {
  if (!PIXEL_ID) return null;
  return <script dangerouslySetInnerHTML={{ __html: loader(PIXEL_ID) }} />;
}
