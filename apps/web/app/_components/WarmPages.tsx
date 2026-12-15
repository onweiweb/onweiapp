"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Loads the pages shoppers open most (the shops and the header links) in the
// background once the current page is idle, so tapping them switches at
// once even on a slow phone connection (2026-12-15: slow page changes on
// phones showed the loader for seconds). Links already on screen are
// loaded by next/link itself. Skipped on Data Saver and 2G.
const ALWAYS = [
  "/collection/all",
  "/collection/pilates",
  "/collection/pickleball",
];

export function WarmPages() {
  const router = useRouter();
  useEffect(() => {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (connection?.saveData || /2g/.test(connection?.effectiveType ?? "")) {
      return;
    }
    const warm = () => {
      const here = window.location.pathname;
      const hrefs = new Set(ALWAYS);
      for (const a of document.querySelectorAll<HTMLAnchorElement>(
        "header a[href^='/'], footer a[href^='/']",
      )) {
        const path = new URL(a.href).pathname;
        if (!path.startsWith("/api/")) hrefs.add(path);
      }
      hrefs.delete(here);
      for (const href of hrefs) router.prefetch(href);
    };
    // After the page has settled, so it never competes with what's on screen.
    const idle =
      window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 2500));
    const start = setTimeout(() => idle(warm), 2000);
    return () => clearTimeout(start);
  }, [router]);
  return null;
}
