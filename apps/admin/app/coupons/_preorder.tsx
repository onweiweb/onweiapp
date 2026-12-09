import {
  formatCurrency,
  getInsiderDefaultPercent,
  getInsiderStackMode,
  getPreorderCampaignForAdmin,
  getPreorderOverview,
  getSiteSetting,
  istDateOf,
  listGiftableItems,
  listInsiderTiers,
  tierState,
  type PreorderCampaignInput,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import Link from "next/link";
import {
  AdminBadge,
  AdminCard,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
} from "../_components/ui";
import { PreorderCampaignForm } from "./_components/PreorderCampaignForm";
import { DEFAULT_CAMPAIGN } from "./_components/defaultCampaign";

const STATE_LABEL = { CLOSED: "Over", LIVE: "Live now", LOCKED: "Coming up" };
const STATE_TONE = {
  CLOSED: "problem",
  LIVE: "success",
  LOCKED: "pending",
} as const;

/** Coupons and discounts > Pre-order. */
export async function PreorderTab({ canManage }: { canManage: boolean }) {
  const [campaign, products, gifts, site, insiderTerms] = await Promise.all([
    getPreorderCampaignForAdmin(),
    prisma.product.findMany({
      where: { deletedAt: null, giftOnly: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    listGiftableItems(),
    getSiteSetting(),
    Promise.all([
      getInsiderDefaultPercent(),
      getInsiderStackMode(),
      listInsiderTiers(),
    ]).then(([percent, mode, tiers]) => ({
      percent,
      mode,
      hasDatedTiers: tiers.length > 0,
    })),
  ]);
  const overview = campaign ? await getPreorderOverview(campaign.id) : null;
  const initial: PreorderCampaignInput = campaign
    ? {
        name: campaign.name,
        isActive: campaign.isActive,
        startDate: istDateOf(campaign.startsAt),
        expectedShipDate: campaign.expectedShipDate
          ? istDateOf(campaign.expectedShipDate)
          : null,
        productIds: campaign.productIds,
        insiderGiftVariantId: campaign.insiderGiftVariantId,
        tiers: campaign.tiers.map((t) => ({
          label: t.label,
          days: t.days,
          percent: t.percent,
          giftVariantId: t.giftVariantId,
          giftLabel: t.giftLabel,
          insidersOnly: t.insidersOnly,
        })),
      }
    : DEFAULT_CAMPAIGN(istDateOf(new Date()));

  return (
    <div className="flex flex-col gap-6">
      <AdminCard className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-onwei-blue">How it works</h2>
        <ol className="list-decimal pl-5 text-sm text-onwei-blue/80">
          <li>
            Only Onwei Insiders can pre-order. Anyone else who tries sees a
            pop-up asking them to apply to become an Insider.
          </li>
          <li>
            Insiders fill their bag with pre-order products and pay in full at
            checkout, online only. The live tier&apos;s discount and gifts are
            locked in, and the stock is held for them.
          </li>
          <li>
            Pre-orders are not sent to iThink by themselves. When the stock is
            ready, open each order and send it to iThink from the order page.
          </li>
          <li>
            To cancel one, use the normal cancel and refund on the order page.
          </li>
        </ol>
        {site.siteMode !== "PREORDERS" ? (
          <p className="text-sm font-semibold text-onwei-blue">
            The site is in {site.siteMode === "LIVE" ? "live shop" : "waitlist"}{" "}
            mode, so customers can&apos;t pre-order yet. Switch to pre-order
            mode in{" "}
            <Link href="/settings" className="underline">
              Settings
            </Link>
            .
          </p>
        ) : null}
      </AdminCard>

      {campaign ? (
        <AdminCard className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-onwei-blue">
              How it&apos;s going
            </h2>
            <Link href="/orders?kind=PREORDER" className="text-sm underline">
              See every pre-order
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Number label="Pre-orders" value={String(overview?.orders ?? 0)} />
            <Number
              label="Items ordered"
              value={String(overview?.units ?? 0)}
            />
            <Number
              label="Paid so far"
              value={formatCurrency(overview?.collected ?? 0)}
            />
            <Number
              label="Pre-orders close"
              value={istDateOf(new Date(campaign.endsAt.getTime() - 1))}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {campaign.tiers.map((tier) => {
              const state = tierState(tier);
              const counts = overview?.byTier.find(
                (t) => t.label === tier.label,
              );
              return (
                <div
                  key={tier.id}
                  className="rounded-[20px] border border-onwei-blue/15 px-4 py-3"
                >
                  <p className="flex items-center gap-2 font-semibold text-onwei-blue">
                    {tier.label} · {tier.percent}% off
                    <AdminBadge tone={STATE_TONE[state]}>
                      {STATE_LABEL[state]}
                    </AdminBadge>
                  </p>
                  <p className="text-sm text-onwei-blue/70">
                    {istDateOf(tier.startsAt)} to{" "}
                    {istDateOf(new Date(tier.endsAt.getTime() - 1))} ·{" "}
                    {counts?.orders ?? 0} pre-orders, {counts?.units ?? 0} items
                  </p>
                </div>
              );
            })}
          </div>
        </AdminCard>
      ) : null}

      {campaign && overview && overview.orders > 0 ? (
        <AdminCard className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-onwei-blue">
            What&apos;s been ordered
          </h2>
          <DemandTable title="By size and colour" rows={overview.items} />
          {overview.gifts.length ? (
            <DemandTable title="Free gifts owed" rows={overview.gifts} />
          ) : null}
        </AdminCard>
      ) : campaign ? (
        <EmptyState
          title="No pre-orders yet"
          description="Numbers show up here once Insiders start pre-ordering."
        />
      ) : null}

      <PreorderCampaignForm
        campaignId={campaign?.id ?? null}
        initial={initial}
        products={products}
        gifts={gifts}
        insiderTerms={insiderTerms}
        canManage={canManage}
      />
    </div>
  );
}

function Number({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[20px] bg-onwei-beige/60 p-4">
      <p className="text-sm text-onwei-blue/70">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-onwei-blue">{value}</p>
    </div>
  );
}

function DemandTable({
  title,
  rows,
}: {
  title: string;
  rows: {
    variantId: string;
    name: string;
    variantLabel: string;
    ordered: number;
    stock: number;
  }[];
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-onwei-blue">{title}</h3>
      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>Item</AdminTableHeaderCell>
          <AdminTableHeaderCell>Ordered</AdminTableHeaderCell>
          <AdminTableHeaderCell>Free stock now</AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {rows.map((r) => (
            <AdminTableRow key={r.variantId}>
              <AdminTableCell>
                {r.name}
                {r.variantLabel ? (
                  <span className="text-onwei-blue/60">
                    {" "}
                    · {r.variantLabel}
                  </span>
                ) : null}
              </AdminTableCell>
              <AdminTableCell>{r.ordered}</AdminTableCell>
              <AdminTableCell>{r.stock}</AdminTableCell>
            </AdminTableRow>
          ))}
        </tbody>
      </AdminTable>
    </div>
  );
}
