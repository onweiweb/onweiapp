import { hasPermission } from "@onwei/auth";
import {
  deriveInStock,
  filterOneOf,
  filterText,
  formatCurrency,
  MISSING_DELIVERY_DETAILS,
  toMinorUnits,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import { requirePageSession } from "../_lib/requirePageSession";
import { DeleteProductButton } from "../_components/DeleteProductButton";
import { ProductThumb } from "../_components/ProductThumb";
import { getSiteSetting, SHOP_ORDER } from "@onwei/core";
import { ShopOrderEditor, type OrderProduct } from "./_shopOrder";
import { PickLabelForm } from "./_pickLabel";
import {
  AdminBadge,
  AdminFilterBar,
  AdminTabLinks,
  AdminPager,
  FilterCount,
  FilterSearch,
  FilterSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  LinkButton,
  PageHeader,
} from "../_components/ui";

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  ACTIVE: "Live",
  ARCHIVED: "Discontinued",
};

const STATUS_TONES = {
  ACTIVE: "success",
  DRAFT: "pending",
  ARCHIVED: "problem",
} as const;

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Live" },
  { value: "DRAFT", label: "Draft" },
  { value: "ARCHIVED", label: "Discontinued" },
] as const;

const TABS = [
  { id: "all", label: "All products" },
  { id: "order", label: "Order on the shop" },
] as const;

function priceText(prices: { toString(): string }[]): string {
  if (prices.length === 0) return "No price yet";
  const minor = prices.map((p) => toMinorUnits(p as never));
  const low = Math.min(...minor);
  const high = Math.max(...minor);
  return low === high
    ? formatCurrency(low, "INR")
    : `${formatCurrency(low, "INR")} to ${formatCurrency(high, "INR")}`;
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    status?: string;
    q?: string;
    missing?: string;
    category?: string;
    tab?: string;
  }>;
}) {
  const { permissions } = await requirePageSession();
  const tabParam = (await searchParams).tab;
  if (tabParam === "order") {
    return (
      <ShopOrderTab canManage={hasPermission(permissions, "product:update")} />
    );
  }
  const canDelete = hasPermission(permissions, "product:delete");
  const params = await searchParams;
  const missingOnly = params.missing === "1";
  const page = parsePage(params.page);
  const statusFilter = filterOneOf(
    params.status,
    STATUS_OPTIONS.map((o) => o.value),
  );
  const query = filterText(params.q);
  const categories = await prisma.category.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const categoryFilter = filterOneOf(
    params.category,
    categories.map((c) => c.id),
  );
  const active = Boolean(
    statusFilter || query || missingOnly || categoryFilter,
  );
  const where = {
    deletedAt: null,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(categoryFilter ? { categoryId: categoryFilter } : {}),
    ...(query
      ? { name: { contains: query, mode: "insensitive" as const } }
      : {}),
    ...(missingOnly ? MISSING_DELIVERY_DETAILS : {}),
  };

  const [fetched, missingCount, total] = await Promise.all([
    prisma.product.findMany({
      where,
      select: {
        id: true,
        name: true,
        status: true,
        images: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          take: 1,
          select: { url: true },
        },
        category: {
          select: {
            name: true,
            boxLengthCm: true,
            boxWidthCm: true,
            boxHeightCm: true,
            boxWeightGrams: true,
          },
        },
        variants: {
          select: {
            price: true,
            weightGrams: true,
            status: true,
            inventory: {
              select: { quantityOnHand: true, quantityReserved: true },
            },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    prisma.product.count({
      where: {
        deletedAt: null,
        status: { not: "ARCHIVED" },
        ...MISSING_DELIVERY_DETAILS,
      },
    }),
    active ? prisma.product.count({ where }) : Promise.resolve(0),
  ]);
  const { rows: products, hasNext } = trimPage(fetched);

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Products"
        description="Everything you sell. Open a product to edit its details, photos and variants."
        actions={<LinkButton href="/products/new">Add a product</LinkButton>}
      />
      <AdminTabLinks basePath="/products" tabs={TABS} active="all" />

      {missingCount > 0 || missingOnly ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-onwei-black/30 bg-onwei-white px-5 py-3 text-sm text-onwei-blue">
          <p>
            {missingCount === 0
              ? "Every product has its delivery details."
              : `${missingCount} ${missingCount === 1 ? "product is" : "products are"} missing delivery details (a weight on a size, or a shipper box on the category). Their orders go to iThink with an estimated size and weight.`}
          </p>
          <LinkButton
            href={
              missingOnly
                ? "/products"
                : `/products?missing=1${statusFilter ? `&status=${statusFilter}` : ""}`
            }
            variant="secondary"
            className="!px-3 !py-1 text-xs"
          >
            {missingOnly ? "Show all products" : "Show them"}
          </LinkButton>
        </div>
      ) : null}

      <AdminFilterBar
        pathname="/products"
        keep={{ missing: missingOnly ? "1" : undefined }}
        active={active}
      >
        <FilterSearch label="Product name" defaultValue={query} />
        <FilterSelect
          label="Status"
          name="status"
          allLabel="All statuses"
          defaultValue={statusFilter}
          options={STATUS_OPTIONS}
        />
        <FilterSelect
          label="Category"
          name="category"
          allLabel="All categories"
          defaultValue={categoryFilter}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
        />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="products" /> : null}

      {products.length === 0 ? (
        active ? (
          <EmptyState
            title="No products match"
            description="Try a different status or search."
            action={
              <LinkButton href="/products" variant="secondary">
                Clear filters
              </LinkButton>
            }
          />
        ) : (
          <EmptyState
            title="No products yet"
            description="Add your first product to start building the catalog."
            action={<LinkButton href="/products/new">Add a product</LinkButton>}
          />
        )
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Product</AdminTableHeaderCell>
            <AdminTableHeaderCell>Category</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            <AdminTableHeaderCell>Price</AdminTableHeaderCell>
            <AdminTableHeaderCell>Stock</AdminTableHeaderCell>
            <AdminTableHeaderCell>
              <span className="sr-only">Actions</span>
            </AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {products.map((product) => {
              const inStock = product.variants.some((variant) =>
                deriveInStock(variant.inventory),
              );
              const thumb = product.images[0]?.url;
              const c = product.category;
              const missingDetails =
                c.boxLengthCm === null ||
                c.boxWidthCm === null ||
                c.boxHeightCm === null ||
                c.boxWeightGrams === null ||
                product.variants.some(
                  (v) => v.weightGrams === null && v.status !== "ARCHIVED",
                );
              return (
                <AdminTableRow key={product.id}>
                  <AdminTableCell>
                    <a
                      href={`/products/${product.id}`}
                      className="flex items-center gap-3 font-medium hover:underline"
                    >
                      <ProductThumb url={thumb} />
                      {product.name}
                    </a>
                    {missingDetails ? (
                      <span className="mt-1 block text-xs text-onwei-black">
                        Missing delivery details
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>{product.category.name}</AdminTableCell>
                  <AdminTableCell>
                    <AdminBadge
                      tone={
                        STATUS_TONES[
                          product.status as keyof typeof STATUS_TONES
                        ] ?? "pending"
                      }
                    >
                      {STATUS_LABELS[product.status] ?? product.status}
                    </AdminBadge>
                  </AdminTableCell>
                  <AdminTableCell>
                    {priceText(product.variants.map((v) => v.price))}
                  </AdminTableCell>
                  <AdminTableCell>
                    {product.variants.length === 0
                      ? "No variants yet"
                      : inStock
                        ? "In stock"
                        : "Out of stock"}
                  </AdminTableCell>
                  <AdminTableCell className="flex justify-end gap-2">
                    <LinkButton
                      href={`/products/${product.id}`}
                      variant="secondary"
                      className="!px-3 !py-1 text-xs"
                    >
                      Edit
                    </LinkButton>
                    {canDelete ? (
                      <DeleteProductButton
                        productId={product.id}
                        productName={product.name}
                        compact
                      />
                    ) : null}
                  </AdminTableCell>
                </AdminTableRow>
              );
            })}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/products"
        page={page}
        hasNext={hasNext}
        params={{
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(query ? { q: query } : {}),
          ...(missingOnly ? { missing: "1" } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
        }}
      />
    </main>
  );
}

/** Products > Order on the shop: each category's products in shop order. */
async function ShopOrderTab({ canManage }: { canManage: boolean }) {
  const [categories, setting] = await Promise.all([
    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        products: {
          // Gift-only products are hidden from shoppers (see saveShopOrder).
          where: { deletedAt: null, giftOnly: false },
          orderBy: SHOP_ORDER,
          select: {
            id: true,
            name: true,
            status: true,
            onweiLoves: true,
            images: {
              orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
              take: 1,
              select: { url: true },
            },
            variants: {
              where: { status: "ACTIVE" },
              select: { price: true },
            },
          },
        },
      },
    }),
    getSiteSetting(),
  ]);
  const filled = categories.filter((c) => c.products.length > 0);

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Products"
        description="Choose the order products show in on the shop, and which ones get the pill on their photo."
        actions={<LinkButton href="/products/new">Add a product</LinkButton>}
      />
      <AdminTabLinks basePath="/products" tabs={TABS} active="order" />
      <PickLabelForm initial={setting.pickBadgeLabel} canManage={canManage} />
      {filled.length === 0 ? (
        <EmptyState
          title="No products yet"
          description="Add a product and it shows up here to put in order."
        />
      ) : (
        filled.map((category) => (
          <ShopOrderEditor
            key={category.id}
            categoryId={category.id}
            categoryName={category.name}
            canManage={canManage}
            initial={category.products.map((p): OrderProduct => {
              const prices = p.variants.map((v) =>
                toMinorUnits(v.price as never),
              );
              return {
                id: p.id,
                name: p.name,
                status: p.status,
                onweiLoves: p.onweiLoves,
                imageUrl: p.images[0]?.url,
                lowestPrice: prices.length ? Math.min(...prices) : null,
                priceText: priceText(p.variants.map((v) => v.price)),
              };
            })}
          />
        ))
      )}
    </main>
  );
}
