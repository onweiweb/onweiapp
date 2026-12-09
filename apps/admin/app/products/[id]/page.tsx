import { notFound } from "next/navigation";
import { hasPermission } from "@onwei/auth";
import { prisma } from "@onwei/database";
import {
  deliveryGapsMessage,
  formatCurrency,
  getDeliveryDetailsGaps,
  resolveSurfaceLimit,
  toMinorUnits,
  mapFeatureChips,
  mapRatings,
  mapCompareRows,
} from "@onwei/core";
import { ProductFaqEditor } from "../../_components/ProductFaqEditor";
import { requirePageSession } from "../../_lib/requirePageSession";
import { DeleteProductButton } from "../../_components/DeleteProductButton";
import { ProductForm } from "../../_components/ProductForm";
import { VariantManager } from "../../_components/VariantManager";
import { ImageManager } from "../../_components/ImageManager";
import { ReviewPlacementManager } from "../../_components/ReviewPlacementManager";
import { ProductCommerceForm } from "../../_components/ProductCommerceForm";
import { AdminBadge, AdminTabLinks, PageHeader } from "../../_components/ui";

const TABS = [
  { id: "details", label: "Details" },
  { id: "photos", label: "Photos" },
  { id: "variants", label: "Variants" },
  { id: "faqs", label: "FAQs" },
  { id: "reviews", label: "Featured reviews" },
  { id: "returns", label: "Returns and tax" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const TAB_HELP: Record<TabId, string> = {
  details: "The text and settings shoppers see on the product page.",
  photos: "Photos shown on the product page. The first one is the main photo.",
  variants:
    "Each size and color you sell, with its own code, price and packed weight. A product can't be bought until it has at least one.",
  faqs: "Questions and answers shown on this product's page.",
  reviews: "Pick which approved reviews show on this product's page.",
  returns: "Whether customers can return it, and its GST details for invoices.",
};

const STATUS: Record<
  string,
  { label: string; tone: "success" | "pending" | "problem" }
> = {
  ACTIVE: { label: "Live", tone: "success" },
  DRAFT: { label: "Draft", tone: "pending" },
  ARCHIVED: { label: "Discontinued", tone: "problem" },
};

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { permissions } = await requirePageSession();
  const { id } = await params;
  const { tab } = await searchParams;
  const active: TabId = TABS.some((t) => t.id === tab)
    ? (tab as TabId)
    : "details";

  const product = await prisma.product.findUnique({ where: { id } });
  // A deleted product is gone from the admin too.
  if (!product || product.deletedAt) notFound();

  const status = STATUS[product.status];
  const gaps = await getDeliveryDetailsGaps(product.id);

  return (
    <main className="flex flex-col gap-5">
      <PageHeader
        title={product.name}
        back={{ href: "/products", label: "Products" }}
        actions={
          <>
            {status ? (
              <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
            ) : null}
            {hasPermission(permissions, "product:delete") ? (
              <DeleteProductButton
                productId={product.id}
                productName={product.name}
                redirectTo="/products"
              />
            ) : null}
          </>
        }
      />
      {gaps.length > 0 ? (
        <p className="rounded-[20px] border border-onwei-black/30 bg-onwei-white px-5 py-3 text-sm text-onwei-blue">
          {deliveryGapsMessage(gaps)}
        </p>
      ) : null}
      <AdminTabLinks basePath={`/products/${id}`} tabs={TABS} active={active} />
      <p className="-mt-2 max-w-3xl text-sm text-onwei-blue/70">
        {TAB_HELP[active]}
      </p>
      <TabBody tab={active} product={product} />
    </main>
  );
}

async function TabBody({
  tab,
  product,
}: {
  tab: TabId;
  product: NonNullable<Awaited<ReturnType<typeof prisma.product.findUnique>>>;
}) {
  const id = product.id;

  if (tab === "details") {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    });
    return (
      <ProductForm
        mode="edit"
        productId={id}
        categories={categories}
        initial={{
          name: product.name,
          slug: product.slug,
          categoryId: product.categoryId,
          description: product.description ?? "",
          status: product.status,
          specs: Array.isArray(product.specs)
            ? (product.specs as { label: string; value: string }[])
            : [],
          whoThisIsFor: product.whoThisIsFor ?? "",
          careInstructions: product.careInstructions ?? "",
          subtitle: product.subtitle ?? "",
          featureChips: mapFeatureChips(product.featureChips),
          warrantyText: product.warrantyText ?? "",
          ratings: mapRatings(product.ratings).map((r) => ({
            label: r.label,
            value: String(r.value),
          })),
          ratingNote: product.ratingNote ?? "",
          countryOfOrigin: product.countryOfOrigin ?? "",
          preorderNote: product.preorderNote ?? "",
          shippingText: product.shippingText ?? "",
          compareRows: mapCompareRows(product.compareRows),
          metaTitle: product.metaTitle ?? "",
          metaDescription: product.metaDescription ?? "",
        }}
      />
    );
  }

  if (tab === "returns") {
    const category = await prisma.category.findUnique({
      where: { id: product.categoryId },
      select: { isReturnable: true },
    });
    return (
      <ProductCommerceForm
        productId={id}
        categoryReturnable={category?.isReturnable ?? true}
        initial={{
          isReturnable: product.isReturnable,
          giftOnly: product.giftOnly,
          hsnCode: product.hsnCode ?? "",
          gstRate:
            product.gstRate === null ? "" : String(Number(product.gstRate)),
        }}
      />
    );
  }

  if (tab === "faqs") {
    const faqs = await prisma.faq.findMany({
      where: { productId: id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        question: true,
        answer: true,
        isActive: true,
        sortOrder: true,
      },
    });
    return <ProductFaqEditor productId={id} faqs={faqs} />;
  }

  if (tab === "photos") {
    const images = await prisma.productImage.findMany({
      where: { productId: id },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    return <ImageManager productId={id} images={images} />;
  }

  if (tab === "variants") {
    const [variants, category] = await Promise.all([
      prisma.productVariant.findMany({ where: { productId: id } }),
      prisma.category.findUnique({
        where: { id: product.categoryId },
        select: {
          name: true,
          boxLengthCm: true,
          boxWidthCm: true,
          boxHeightCm: true,
          boxWeightGrams: true,
        },
      }),
    ]);
    const box =
      category &&
      category.boxLengthCm !== null &&
      category.boxWidthCm !== null &&
      category.boxHeightCm !== null &&
      category.boxWeightGrams !== null
        ? `Packed in the ${category.name} box, ${Number(category.boxLengthCm)} x ${Number(category.boxWidthCm)} x ${Number(category.boxHeightCm)} cm, ${category.boxWeightGrams} g empty`
        : null;
    return (
      <VariantManager
        boxText={box}
        categoryHref={`/categories/${product.categoryId}`}
        productId={id}
        variants={variants.map((variant) => ({
          id: variant.id,
          sku: variant.sku,
          attributes: variant.attributes as Record<string, string>,
          priceFormatted: formatCurrency(toMinorUnits(variant.price), "INR"),
          status: variant.status,
          weightGrams: variant.weightGrams,
        }))}
      />
    );
  }

  const [approvedReviews, placements, reviewLimit] = await Promise.all([
    prisma.review.findMany({
      where: { targetType: "PRODUCT", productId: id, isApproved: true },
      orderBy: { submittedAt: "desc" },
    }),
    prisma.reviewPlacement.findMany({
      where: { surface: "PRODUCT_WALL", productId: id },
      include: { review: true },
      orderBy: { sortOrder: "asc" },
    }),
    resolveSurfaceLimit("PRODUCT_WALL", id),
  ]);
  const featuredReviewIds = new Set(placements.map((p) => p.reviewId));

  return (
    <ReviewPlacementManager
      surface="PRODUCT_WALL"
      productId={id}
      placements={placements.map((p) => ({
        placementId: p.id,
        reviewId: p.reviewId,
        rating: p.review.rating,
        title: p.review.title,
        body: p.review.body,
        authorDisplay: p.review.authorDisplay,
      }))}
      candidates={approvedReviews
        .filter((review) => !featuredReviewIds.has(review.id))
        .map((review) => ({
          id: review.id,
          rating: review.rating,
          title: review.title,
          body: review.body,
          authorDisplay: review.authorDisplay,
        }))}
      limit={reviewLimit}
    />
  );
}
