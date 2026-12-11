"use client";

import { useReportWebVitals } from "next/web-vitals";
import { track } from "../../lib/analytics/track";
import { connectionType } from "../../lib/analytics/speed";

// Sends a page speed number to analytics only when it's rated poor, so we
// see what real phones go through (owner, 2026-12-11).
export function WebVitals() {
  useReportWebVitals((metric) => {
    if (metric.rating !== "poor") return;
    track("web_vital", {
      name: metric.name,
      value: Math.round(metric.value),
      page_path: window.location.pathname,
      connection: connectionType(),
    });
  });
  return null;
}
