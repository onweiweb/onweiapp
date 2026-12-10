import { prisma } from "@onwei/database";
import { getSiteSetting } from "@onwei/core";
import { hasPermission } from "@onwei/auth";
import { HomepageContentForm } from "../../_components/HomepageContentForm";
import { requirePageSession } from "../../_lib/requirePageSession";
import { ValuePropsEditor } from "../../_components/ValuePropsEditor";
import { InstagramPhotosEditor } from "../../_components/InstagramPhotosEditor";
import { MarqueeItemsEditor } from "../../_components/MarqueeItemsEditor";
import { AdminTabLinks, PageHeader } from "../../_components/ui";

const TABS = [
  { id: "value-props", label: "Value props" },
  { id: "instagram", label: "Instagram photos" },
  { id: "marquee", label: "Marquee tickers" },
  { id: "reviews-videos", label: "Reviews number and videos" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const DESCRIPTIONS: Record<TabId, string> = {
  "value-props":
    "The three cards shown on the homepage and every product page.",
  instagram:
    "The photo strip on the homepage, shop and product pages. Every photo opens your Instagram page. Upload your favourite posts and put them in order.",
  "reviews-videos":
    "The number in the reviews heading, and the YouTube videos on the homepage and the Shop all page.",
  marquee:
    'The scrolling text bars. The homepage has two, and each product page has its own. Short taglines only (e.g. "Built for Indian courts"), not customer reviews. Those live under Reviews and Review placements instead.',
};

// Only the open tab loads its data, so the page stays quick.
export default async function HomepageSectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const staff = await requirePageSession("content:manage");
  const { tab } = await searchParams;
  const active: TabId = TABS.some((t) => t.id === tab)
    ? (tab as TabId)
    : "value-props";

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Homepage sections"
        description="Cards, photos and tickers shown around the storefront."
      />
      <AdminTabLinks basePath="/content/homepage" tabs={TABS} active={active} />
      <p className="max-w-3xl text-sm text-onwei-blue/70">
        {DESCRIPTIONS[active]}
      </p>
      <TabBody
        tab={active}
        canManage={hasPermission(staff.permissions, "content:manage")}
      />
    </main>
  );
}

async function TabBody({ tab, canManage }: { tab: TabId; canManage: boolean }) {
  if (tab === "reviews-videos") {
    const setting = await getSiteSetting();
    return (
      <HomepageContentForm
        canManage={canManage}
        initial={{
          moversCount: setting.moversCount ? String(setting.moversCount) : "",
          homeVideoDesktopUrl: setting.homeVideoDesktopUrl ?? "",
          homeVideoMobileUrl: setting.homeVideoMobileUrl ?? "",
          collectionVideoDesktopUrl: setting.collectionVideoDesktopUrl ?? "",
          collectionVideoMobileUrl: setting.collectionVideoMobileUrl ?? "",
          showFindYourWei: setting.showFindYourWei,
        }}
      />
    );
  }

  if (tab === "value-props") {
    const items = await prisma.valueProp.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    return <ValuePropsEditor items={items} />;
  }

  if (tab === "instagram") {
    const items = await prisma.instagramPhoto.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    return <InstagramPhotosEditor items={items} />;
  }

  const items = await prisma.marqueeItem.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
  });
  const groups = [
    { placement: "HOME_HERO", title: "Homepage hero" },
    { placement: "HOME_SHOWCASE", title: "Homepage showcase" },
    { placement: "PDP", title: "Product page" },
  ] as const;
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      {groups.map((group) => (
        <section key={group.placement} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold uppercase">{group.title}</h2>
          <MarqueeItemsEditor
            placement={group.placement}
            items={items.filter((item) => item.placement === group.placement)}
          />
        </section>
      ))}
    </div>
  );
}
