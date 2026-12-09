import { filterOneOf, filterText } from "@onwei/core";
import { prisma } from "@onwei/database";
import {
  AdminBadge,
  AdminFilterBar,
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

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; visible?: string }>;
}) {
  const params = await searchParams;
  const query = filterText(params.q);
  const visible = filterOneOf(params.visible, ["yes", "no"]);
  const active = Boolean(query || visible);
  const categories = await prisma.category.findMany({
    where: {
      ...(visible ? { isActive: visible === "yes" } : {}),
      ...(query ? { name: { contains: query, mode: "insensitive" } } : {}),
    },
    orderBy: { sortOrder: "asc" },
    include: {
      _count: { select: { products: { where: { deletedAt: null } } } },
    },
  });

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title="Categories"
        description="The groups shoppers browse by, such as Pickleball or Pilates."
        actions={<LinkButton href="/categories/new">Add a category</LinkButton>}
      />

      <AdminFilterBar pathname="/categories" active={active}>
        <FilterSearch label="Category name" defaultValue={query} />
        <FilterSelect
          label="On the site"
          name="visible"
          allLabel="Visible and hidden"
          defaultValue={visible}
          options={[
            { value: "yes", label: "Visible" },
            { value: "no", label: "Hidden" },
          ]}
        />
      </AdminFilterBar>
      {active ? (
        <FilterCount total={categories.length} noun="categories" />
      ) : null}

      {categories.length === 0 && active ? (
        <EmptyState title="Nothing matches these filters" />
      ) : categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Add your first category to start organizing products."
          action={
            <LinkButton href="/categories/new">Add a category</LinkButton>
          }
        />
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Name</AdminTableHeaderCell>
            <AdminTableHeaderCell>Products</AdminTableHeaderCell>
            <AdminTableHeaderCell>Visible on site</AdminTableHeaderCell>
            <AdminTableHeaderCell>Shipper box</AdminTableHeaderCell>
            <AdminTableHeaderCell>
              <span className="sr-only">Actions</span>
            </AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {categories.map((category) => (
              <AdminTableRow key={category.id}>
                <AdminTableCell className="font-medium">
                  {category.name}
                </AdminTableCell>
                <AdminTableCell>{category._count.products}</AdminTableCell>
                <AdminTableCell>
                  <AdminBadge tone={category.isActive ? "success" : "pending"}>
                    {category.isActive ? "Visible" : "Hidden"}
                  </AdminBadge>
                </AdminTableCell>
                <AdminTableCell>
                  {category.boxLengthCm !== null &&
                  category.boxWidthCm !== null &&
                  category.boxHeightCm !== null &&
                  category.boxWeightGrams !== null ? (
                    `${Number(category.boxLengthCm)} x ${Number(category.boxWidthCm)} x ${Number(category.boxHeightCm)} cm, ${category.boxWeightGrams} g`
                  ) : (
                    <AdminBadge tone="problem">Not set</AdminBadge>
                  )}
                </AdminTableCell>
                <AdminTableCell className="text-right">
                  <LinkButton
                    href={`/categories/${category.id}`}
                    variant="secondary"
                    className="!px-3 !py-1 text-xs"
                  >
                    Edit
                  </LinkButton>
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
    </main>
  );
}
