import Link from "next/link";
import {
  countNewWarrantyClaims,
  filterDate,
  filterOneOf,
  filterText,
  listWarrantyClaimProducts,
  listWarrantyClaims,
} from "@onwei/core";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import {
  AdminBadge,
  AdminCard,
  AdminFilterBar,
  AdminPager,
  AdminTabLinks,
  EmptyState,
  FilterDates,
  FilterSearch,
  FilterSelect,
  PageHeader,
} from "../_components/ui";
import { ClaimStatusControl } from "./_components/ClaimStatusControl";

const TABS = [
  { id: "open", label: "To handle" },
  { id: "approved", label: "Approved" },
  { id: "declined", label: "Declined" },
  { id: "all", label: "All" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const STATUS_LABEL = {
  NEW: { label: "New", tone: "pending" },
  IN_REVIEW: { label: "Looking into it", tone: "active" },
  APPROVED: { label: "Approved", tone: "success" },
  DECLINED: { label: "Declined", tone: "problem" },
} as const;

const isVideo = (url: string) => /\.(mp4|mov|webm)(\?|$)/i.test(url);

export default async function WarrantyClaimsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    q?: string;
    product?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requirePageSession("customer:view");
  const params = await searchParams;
  const tab: TabId = TABS.some((t) => t.id === params.tab)
    ? (params.tab as TabId)
    : "open";
  const page = parsePage(params.page);
  const search = filterText(params.q);
  const from = filterDate(params.from);
  const to = filterDate(params.to);
  const productNames = await listWarrantyClaimProducts();
  const product = filterOneOf(params.product, productNames);
  const active = Boolean(search || from || to || product);

  const [fetched, newCount] = await Promise.all([
    listWarrantyClaims({
      statuses:
        tab === "open"
          ? ["NEW", "IN_REVIEW"]
          : tab === "approved"
            ? ["APPROVED"]
            : tab === "declined"
              ? ["DECLINED"]
              : undefined,
      search,
      productName: product,
      from,
      to,
      ...pageWindow(page),
    }),
    countNewWarrantyClaims(),
  ]);
  const { rows, hasNext } = trimPage(fetched);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Warranty claims"
        description="Claims sent from the Warranty page. Look at the photos, check the order, then approve or decline. Reply to the customer by email or phone."
      />
      <AdminTabLinks
        basePath="/warranty-claims"
        active={tab}
        tabs={TABS.map((t) =>
          t.id === "open" && newCount > 0
            ? { id: t.id, label: `${t.label} (${newCount} new)` }
            : t,
        )}
      />
      <AdminFilterBar
        pathname="/warranty-claims"
        keep={{ tab }}
        active={active}
      >
        <FilterSearch
          label="Name, email, phone, order ID or words"
          defaultValue={search}
        />
        <FilterSelect
          label="Product"
          name="product"
          allLabel="Every product"
          defaultValue={product}
          options={productNames.map((name) => ({ value: name, label: name }))}
        />
        <FilterDates label="Sent" from={from} to={to} />
      </AdminFilterBar>
      {rows.length === 0 ? (
        <EmptyState
          title={
            active
              ? "Nothing matches these filters"
              : tab === "open"
                ? "No claims waiting"
                : "No claims here"
          }
          description="New claims from the Warranty page show up here."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((c) => (
            <li key={c.id}>
              <AdminCard className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="font-semibold text-onwei-blue">
                      {c.productName}
                    </p>
                    <p className="text-sm text-onwei-blue">
                      {c.fullName} ·{" "}
                      <a className="underline" href={`mailto:${c.email}`}>
                        {c.email}
                      </a>{" "}
                      ·{" "}
                      <a className="underline" href={`tel:${c.phone}`}>
                        {c.phone}
                      </a>
                    </p>
                    <p className="text-sm text-onwei-blue/80">
                      Order ID they gave: {c.orderNumber}{" "}
                      {c.orderId ? (
                        <Link
                          className="underline"
                          href={`/orders/${c.orderId}`}
                        >
                          Open the order
                        </Link>
                      ) : (
                        <span className="text-onwei-blue/60">
                          (no order with this ID)
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <AdminBadge tone={STATUS_LABEL[c.status].tone}>
                      {STATUS_LABEL[c.status].label}
                    </AdminBadge>
                    <span className="text-xs text-onwei-blue/60">
                      {c.createdAt.toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                </div>
                {c.issue ? (
                  <p className="whitespace-pre-line text-sm text-onwei-blue">
                    {c.issue}
                  </p>
                ) : (
                  <p className="text-sm text-onwei-blue/60">
                    No description given.
                  </p>
                )}
                {c.mediaUrls.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {c.mediaUrls.map((url) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="block size-24 overflow-hidden rounded-lg bg-onwei-beige"
                      >
                        {isVideo(url) ? (
                          <video
                            src={url}
                            muted
                            preload="metadata"
                            className="size-full object-cover"
                          />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={url}
                            alt="Photo from the claim"
                            className="size-full object-cover"
                          />
                        )}
                      </a>
                    ))}
                  </div>
                ) : null}
                <ClaimStatusControl
                  id={c.id}
                  status={c.status}
                  staffNote={c.staffNote}
                />
              </AdminCard>
            </li>
          ))}
        </ul>
      )}
      <AdminPager
        pathname="/warranty-claims"
        page={page}
        hasNext={hasNext}
        params={{ tab, q: search, product, from, to }}
      />
    </main>
  );
}
