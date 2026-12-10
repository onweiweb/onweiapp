import {
  SITE_PHOTO_PAGES,
  SITE_PHOTO_SLOTS,
  listSitePhotoRows,
} from "@onwei/core";
import { hasPermission } from "@onwei/auth";
import { requirePageSession } from "../../_lib/requirePageSession";
import { AdminCard, AdminTabLinks, PageHeader } from "../../_components/ui";
import { SitePhotoCard } from "./_photoCard";

// Storefront photos staff can replace (owner, 2026-12-10). One tab per page;
// each card shows the photo on the site now, where it appears and the best
// size. Hand-drawn artwork stays fixed (listed at the bottom).
const TABS = SITE_PHOTO_PAGES.map((page) => ({
  id: page.toLowerCase().replace(/\s+/g, "-"),
  label: page,
}));

export default async function SitePhotosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const staff = await requirePageSession("content:manage");
  const canManage = hasPermission(staff.permissions, "content:manage");
  const { tab } = await searchParams;
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]!;
  const page = SITE_PHOTO_PAGES[TABS.indexOf(active)]!;
  const rows = await listSitePhotoRows();
  const byKey = new Map(rows.map((row) => [row.slot, row]));
  // The originals live in the storefront, so show them from there.
  const webUrl = (process.env.WEB_APP_URL ?? "https://www.onwei.in").replace(
    /\/$/,
    "",
  );
  // Uploads are full Blob links; a site path (e.g. set by hand) is shown
  // from the storefront too.
  const absolute = (url: string) =>
    url.startsWith("/") ? `${webUrl}${url}` : url;

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Site photos"
        description="Replace the photos around the storefront. Changes show on the site within a few seconds."
      />
      <AdminTabLinks
        basePath="/content/photos"
        tabs={TABS}
        active={active.id}
      />
      <div className="grid gap-4 xl:grid-cols-2">
        {SITE_PHOTO_SLOTS.filter((slot) => slot.page === page).map((slot) => {
          const row = byKey.get(slot.key);
          return (
            <SitePhotoCard
              key={slot.key}
              canManage={canManage}
              slot={{
                key: slot.key,
                label: slot.label,
                where: slot.where,
                size: slot.size,
                hasMobile: slot.hasMobile,
                defaultAlt: slot.defaultAlt,
                defaultFocus: slot.defaultFocus,
                originalUrl: `${webUrl}${slot.defaultSrc}`,
              }}
              current={
                row
                  ? {
                      imageUrl: absolute(row.imageUrl),
                      mobileImageUrl: row.mobileImageUrl
                        ? absolute(row.mobileImageUrl)
                        : null,
                      altText: row.altText,
                      focus: row.focus,
                      updatedAt: row.updatedAt.toISOString(),
                    }
                  : null
              }
            />
          );
        })}
      </div>
      <AdminCard className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-onwei-blue">
          Fixed artwork
        </h2>
        <p className="text-sm text-onwei-blue/70">
          The hand-drawn arrows, underlines, circles, stamps and highlights, the
          footer art and the waitlist card pictures can&apos;t be changed here.
          Each one is drawn to sit on a particular word or edge of the design,
          so a different picture would look broken. Ask the designer if one
          needs to change.
        </p>
      </AdminCard>
    </main>
  );
}
