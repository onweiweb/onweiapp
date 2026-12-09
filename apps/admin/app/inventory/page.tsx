import {
  AdminBadge,
  AdminFilterBar,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  FilterCount,
  FilterSearch,
  FilterSelect,
  PageHeader,
} from "../_components/ui";
import {
  ensureStockRows,
  filterOneOf,
  filterText,
  listInventory,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import { InventoryAdjustRow } from "../_components/InventoryAdjustRow";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    lowStockOnly?: string;
    stock?: string;
    q?: string;
    category?: string;
    kind?: string;
  }>;
}) {
  const params = await searchParams;
  // Old "Running low" links used ?lowStockOnly=true.
  const stock =
    filterOneOf(params.stock, ["low", "out"]) ??
    (params.lowStockOnly === "true" ? "low" : undefined);
  const query = filterText(params.q);
  const categories = await prisma.category.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const category = filterOneOf(
    params.category,
    categories.map((c) => c.id),
  );
  const kind = filterOneOf(params.kind, ["gift", "sale"]);
  const active = Boolean(stock || query || category || kind);
  // Products added in admin or by the sheet import get their stock rows here
  // if they have none yet (a no-op once they do).
  await ensureStockRows();
  const rows = await listInventory({
    stock,
    search: query,
    categoryId: category,
    kind,
  });

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Inventory"
        description="Stock on hand for every variant, including gifts like mystery boxes (marked Gift, never shown to shoppers). Adjust counts when stock arrives or goes missing."
      />

      <AdminFilterBar pathname="/inventory" active={active}>
        <FilterSearch label="Product name or SKU" defaultValue={query} />
        <FilterSelect
          label="Stock"
          name="stock"
          allLabel="All stock"
          defaultValue={stock}
          options={[
            { value: "low", label: "Running low" },
            { value: "out", label: "Out of stock" },
          ]}
        />
        <FilterSelect
          label="Category"
          name="category"
          allLabel="All categories"
          defaultValue={category}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
        />
        <FilterSelect
          label="Type"
          name="kind"
          allLabel="Everything"
          defaultValue={kind}
          options={[
            { value: "sale", label: "On sale in the shop" },
            { value: "gift", label: "Gifts (not shown to shoppers)" },
          ]}
        />
      </AdminFilterBar>
      {active ? <FilterCount total={rows.length} noun="stock rows" /> : null}

      {rows.length === 0 ? (
        <EmptyState
          title={
            active
              ? stock === "low" && !query && !category
                ? "Nothing is running low right now"
                : "Nothing matches these filters"
              : "No stock records yet"
          }
          description={
            active ? undefined : "Add a product with a variant first."
          }
        />
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Product</AdminTableHeaderCell>
            <AdminTableHeaderCell>SKU</AdminTableHeaderCell>
            <AdminTableHeaderCell>Warehouse</AdminTableHeaderCell>
            <AdminTableHeaderCell>On hand</AdminTableHeaderCell>
            <AdminTableHeaderCell>Reserved</AdminTableHeaderCell>
            <AdminTableHeaderCell>Adjust</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {rows.map((row) => {
              const isLow = row.quantityOnHand <= row.reorderThreshold;
              return (
                <AdminTableRow key={row.id}>
                  <AdminTableCell className="font-medium">
                    {row.productVariant.product.name}
                    {row.productVariant.product.giftOnly ? (
                      <span className="ml-2">
                        <AdminBadge tone="active">Gift</AdminBadge>
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell className="font-mono text-xs">
                    {row.productVariant.sku}
                  </AdminTableCell>
                  <AdminTableCell>{row.warehouse.name}</AdminTableCell>
                  <AdminTableCell>
                    {row.quantityOnHand}
                    {isLow ? (
                      <span className="ml-2">
                        <AdminBadge tone="problem">Running low</AdminBadge>
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>{row.quantityReserved}</AdminTableCell>
                  <AdminTableCell>
                    <InventoryAdjustRow
                      productVariantId={row.productVariantId}
                      warehouseId={row.warehouseId}
                    />
                  </AdminTableCell>
                </AdminTableRow>
              );
            })}
          </tbody>
        </AdminTable>
      )}
    </main>
  );
}
