"use client";

import { useEffect, useRef } from "react";

// Applies a filter bar as soon as a dropdown or date changes (owner,
// 2026-12-11: choosing a filter and nothing happening until "Filter" was
// pressed looked broken). Typed searches still go with Enter or Search.
export function FilterAutoSubmit() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    function onChange(event: Event) {
      const target = event.target as HTMLElement;
      if (
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLInputElement && target.type === "date")
      )
        form?.requestSubmit();
    }
    form.addEventListener("change", onChange);
    return () => form.removeEventListener("change", onChange);
  }, []);
  return <span ref={ref} hidden />;
}
