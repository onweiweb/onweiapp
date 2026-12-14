import {
  SITE_LAYOUTS,
  SITE_TEXT_PAGES,
  SITE_TEXT_SLOTS,
  countSiteContentDrafts,
  listSiteContentRows,
  listSiteContentVersions,
  parseStoredLayout,
  resolveLayout,
  type SiteTextPage,
  type SiteTextSlot,
} from "@onwei/core";
import { hasPermission } from "@onwei/auth";
import { requirePageSession } from "../../_lib/requirePageSession";
import { AdminTabLinks, PageHeader } from "../../_components/ui";
import { PublishBar } from "./_publishBar";
import { SiteTextForm } from "./_textForm";
import { SiteTextHistory } from "./_history";
import type { LayoutView, TextSpotView } from "./_shared";

// Storefront words, menu names and menu order (handover build, 2026-12-14).
// Changes are drafts until Publish; Preview shows them on the real site
// first. The list of spots lives in core (SITE_TEXT_SLOTS, SITE_LAYOUTS).
const slug = (label: string) => label.toLowerCase().replace(/\s+/g, "-");
const TABS = [
  ...SITE_TEXT_PAGES.map((page) => ({ id: slug(page), label: page })),
  { id: "history", label: "History" },
];

/** Which menus are edited on which tab. */
const TAB_LAYOUTS: Partial<Record<SiteTextPage, string[]>> = {
  "Header and menus": ["nav"],
  Footer: ["footer.shop", "footer.about", "footer.policies"],
};

const WHEN = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export default async function SiteTextPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const staff = await requirePageSession("content:manage");
  const canManage = hasPermission(staff.permissions, "content:manage");
  const { tab } = await searchParams;
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]!;
  const pending = await countSiteContentDrafts();

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Site text"
        description="Change the words on the storefront, and the names and order of the menu links. Save keeps a draft, Preview shows it on the real site, Publish puts it live."
        actions={
          <PublishBar pending={pending} previewPath="/" canManage={canManage} />
        }
      />
      <AdminTabLinks basePath="/content/text" tabs={TABS} active={active.id} />
      {active.id === "history" ? (
        <HistoryTab canManage={canManage} />
      ) : (
        <EditTab
          page={SITE_TEXT_PAGES.find((p) => slug(p) === active.id)!}
          canManage={canManage}
        />
      )}
    </main>
  );
}

async function EditTab({
  page,
  canManage,
}: {
  page: SiteTextPage;
  canManage: boolean;
}) {
  const rows = await listSiteContentRows();
  const textRows = new Map(rows.text.map((row) => [row.key, row]));
  const layoutRows = new Map(rows.layouts.map((row) => [row.page, row]));

  const spots: TextSpotView[] = (SITE_TEXT_SLOTS as readonly SiteTextSlot[])
    .filter((slot) => slot.page === page)
    .map((slot) => {
      const row = textRows.get(slot.key);
      return {
        key: slot.key,
        section: slot.section,
        label: slot.label,
        help: slot.help ?? null,
        original: slot.default,
        maxLength: slot.maxLength,
        multiline: !!slot.multiline,
        locked: slot.locked ?? null,
        live: row?.value ?? slot.default,
        draft: slot.locked ? null : (row?.draft ?? null),
      };
    });

  const layouts: LayoutView[] = (TAB_LAYOUTS[page] ?? []).flatMap((key) => {
    const list = SITE_LAYOUTS.find((l) => l.key === key);
    if (!list) return [];
    const row = layoutRows.get(key);
    const draft = parseStoredLayout(row?.draft);
    return [
      {
        key,
        label: list.label,
        help: ("help" in list ? list.help : null) ?? null,
        items: list.items.map((item) => ({
          id: item.id,
          label: item.label,
          href: item.href ?? null,
          canHide: item.canHide,
        })),
        live: resolveLayout(key, parseStoredLayout(row?.sections)),
        draft: draft ? resolveLayout(key, draft) : null,
      },
    ];
  });

  return (
    <SiteTextForm
      // A fresh form after each save or publish, so it starts from what's stored.
      key={JSON.stringify([
        rows.text.map((r) => [r.key, r.value, r.draft]),
        rows.layouts.map((r) => [r.page, r.sections, r.draft]),
      ])}
      title={page}
      spots={spots}
      layouts={layouts}
      canManage={canManage}
    />
  );
}

async function HistoryTab({ canManage }: { canManage: boolean }) {
  const versions = await listSiteContentVersions(30);
  return (
    <SiteTextHistory
      canManage={canManage}
      versions={versions.map((v) => ({
        id: v.id,
        when: WHEN.format(v.createdAt),
        who: v.staffName ?? "Someone (account removed)",
        note: v.note,
        changedCount: v.changedCount,
      }))}
    />
  );
}
