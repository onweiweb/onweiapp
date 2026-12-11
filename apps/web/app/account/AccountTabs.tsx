"use client";

import { useState, type ReactNode } from "react";

export type AccountTabId = "orders" | "profile" | "addresses";

const TABS: { id: AccountTabId; label: string }[] = [
  { id: "orders", label: "Orders" },
  { id: "profile", label: "Profile" },
  { id: "addresses", label: "Addresses" },
];

/**
 * Orders, Profile and Addresses arrive with the page, so switching is
 * instant. Each tab used to be a link that rebuilt the whole page on the
 * server: the page jumped to the top and showed the loader every time
 * (2026-12-11). The link still updates (?tab=) so a refresh or a shared
 * link opens the same tab, without adding a step to the back button.
 */
export function AccountTabs({
  initial,
  panels,
}: {
  initial: AccountTabId;
  panels: Record<AccountTabId, ReactNode>;
}) {
  const [tab, setTab] = useState<AccountTabId>(initial);
  return (
    <>
      <div role="tablist" aria-label="Account sections" className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`account-tab-${t.id}`}
            aria-selected={t.id === tab}
            aria-controls={`account-panel-${t.id}`}
            onClick={() => {
              setTab(t.id);
              const url = new URL(window.location.href);
              url.searchParams.set("tab", t.id);
              window.history.replaceState(window.history.state, "", url);
            }}
            className={`ui-btn rounded-full px-5 py-2 font-grotesk text-[length:max(0.75rem,11px)] uppercase ${t.id === tab ? "bg-onwei-blue text-onwei-beige" : "border border-onwei-blue"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {TABS.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`account-panel-${t.id}`}
          aria-labelledby={`account-tab-${t.id}`}
          hidden={t.id !== tab}
        >
          {panels[t.id]}
        </div>
      ))}
    </>
  );
}
