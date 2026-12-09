import Link from "next/link";
import { filterOneOf, filterText, istDayRange } from "@onwei/core";
import { prisma } from "@onwei/database";
import type { Prisma, ReviewSource } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import { REVIEW_SOURCE_LABELS } from "../_lib/reviewLabels";
import { ReviewModerationButtons } from "../_components/ReviewModerationButtons";
import { ReviewMediaEditor } from "../_components/ReviewMediaEditor";
import {
  AdminBadge,
  AdminButton,
  AdminFilterBar,
  AdminPager,
  FilterCount,
  FilterDates,
  FilterSearch,
  FilterSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  reviewApprovalTone,
  PageHeader,
} from "../_components/ui";

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{
    isApproved?: string;
    page?: string;
    rating?: string;
    product?: string;
    source?: string;
    q?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requirePageSession("review:moderate");
  const params = await searchParams;
  const page = parsePage(params.page);
  const isApproved = filterOneOf(params.isApproved, ["true", "false"]);
  const rating = filterOneOf(params.rating, ["1", "2", "3", "4", "5"]);
  const source = filterOneOf(
    params.source,
    Object.keys(REVIEW_SOURCE_LABELS) as ReviewSource[],
  );
  const query = filterText(params.q);
  const submitted = istDayRange(params.from, params.to);
  const products = await prisma.product.findMany({
    where: { deletedAt: null, reviews: { some: {} } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  // "brand" is the Onwei-wide reviews with no product.
  const product = filterOneOf(params.product, [
    "brand",
    ...products.map((p) => p.id),
  ]);
  const active = Boolean(
    isApproved || rating || source || product || query || submitted,
  );

  const where: Prisma.ReviewWhereInput = {
    ...(isApproved ? { isApproved: isApproved === "true" } : {}),
    ...(rating ? { rating: Number(rating) } : {}),
    ...(source ? { source } : {}),
    ...(product === "brand"
      ? { productId: null }
      : product
        ? { productId: product }
        : {}),
    ...(submitted ? { submittedAt: submitted } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { body: { contains: query, mode: "insensitive" } },
            { authorDisplay: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [fetched, waiting, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: { product: true },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    prisma.review.count({ where: { isApproved: false } }),
    active ? prisma.review.count({ where }) : Promise.resolve(0),
  ]);
  const { rows: reviews, hasNext } = trimPage(fetched);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Reviews"
        description={
          <>
            Approve or hide reviews before they show on the site. Shoppers can
            write one from the homepage, category pages and product pages.
            {waiting > 0 ? (
              <>
                {" "}
                <Link
                  href="/reviews?isApproved=false"
                  className="font-semibold underline"
                >
                  {waiting} waiting for approval
                </Link>
                .
              </>
            ) : null}
          </>
        }
        actions={
          <>
            <Link href="/reviews/new">
              <AdminButton>Add review</AdminButton>
            </Link>
          </>
        }
      />

      <AdminFilterBar pathname="/reviews" active={active}>
        <FilterSearch label="Words, name or email" defaultValue={query} />
        <FilterSelect
          label="Status"
          name="isApproved"
          allLabel="All"
          defaultValue={isApproved}
          options={[
            { value: "false", label: "Awaiting review" },
            { value: "true", label: "Live" },
          ]}
        />
        <FilterSelect
          label="Stars"
          name="rating"
          allLabel="Any rating"
          defaultValue={rating}
          options={["5", "4", "3", "2", "1"].map((n) => ({
            value: n,
            label: `${n} stars`,
          }))}
        />
        <FilterSelect
          label="For"
          name="product"
          allLabel="Every product"
          defaultValue={product}
          options={[
            { value: "brand", label: "Onwei (brand)" },
            ...products.map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
        <FilterSelect
          label="Source"
          name="source"
          allLabel="Any source"
          defaultValue={source}
          options={Object.entries(REVIEW_SOURCE_LABELS).map(
            ([value, label]) => ({ value, label }),
          )}
        />
        <FilterDates label="Written" from={params.from} to={params.to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="reviews" /> : null}

      {reviews.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active ? "No reviews match these filters." : "No reviews yet."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>For</AdminTableHeaderCell>
            <AdminTableHeaderCell>Rating</AdminTableHeaderCell>
            <AdminTableHeaderCell>Review</AdminTableHeaderCell>
            <AdminTableHeaderCell>Source</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            <AdminTableHeaderCell>Action</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {reviews.map((review) => (
              <AdminTableRow key={review.id}>
                <AdminTableCell>
                  {review.product?.name ?? "Onwei (brand)"}
                </AdminTableCell>
                <AdminTableCell>{review.rating} / 5</AdminTableCell>
                <AdminTableCell className="max-w-xs">
                  {review.title ? (
                    <p className="font-medium">{review.title}</p>
                  ) : null}
                  <p className="text-onwei-blue/70">{review.body}</p>
                  <p className="mt-1 text-xs text-onwei-blue/60">
                    {review.authorDisplay ?? "No name"}
                    {review.isVerifiedPurchase
                      ? " · bought and received it"
                      : ""}
                  </p>
                  <ReviewMediaEditor
                    reviewId={review.id}
                    mediaUrls={review.mediaUrls}
                  />
                </AdminTableCell>
                <AdminTableCell>
                  {REVIEW_SOURCE_LABELS[review.source]}
                </AdminTableCell>
                <AdminTableCell>
                  <AdminBadge tone={reviewApprovalTone(review.isApproved)}>
                    {review.isApproved ? "Live" : "Awaiting review"}
                  </AdminBadge>
                </AdminTableCell>
                <AdminTableCell>
                  <ReviewModerationButtons
                    reviewId={review.id}
                    isApproved={review.isApproved}
                  />
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/reviews"
        page={page}
        hasNext={hasNext}
        params={{
          isApproved,
          rating,
          product,
          source,
          q: query,
          from: params.from,
          to: params.to,
        }}
      />
    </main>
  );
}
