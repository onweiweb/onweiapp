import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@onwei/database";
import { renderReviewRequestEmail, sendEmailSafely } from "@onwei/emails";
import { orderEmailAddress } from "../commerce/orderContact";
import { checkSiteReview, type SiteReviewError } from "./submitReview";

// Review request after delivery (owner, 2026-12-10). Five days after an order
// is delivered, the customer gets one email with a row of stars per product.
// Each star links to /review with a signed token (order + product), so they
// can review without signing in. Reviews land unapproved and Verified, like
// every other review, for staff to approve in admin.

export const REVIEW_REQUEST_DAYS_AFTER_DELIVERY = 5;
/** Orders delivered longer ago than this are not asked (too late to ask). */
const GIVE_UP_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** A link token for reviewing one product from one order. */
export function reviewLinkToken(
  orderId: string,
  productId: string,
  secret: string,
): string {
  const payload = Buffer.from(`${orderId}.${productId}`).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/** The order and product a token is for, or null if it was tampered with. */
export function readReviewLinkToken(
  token: string,
  secret: string,
): { orderId: string; productId: string } | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given))
    return null;
  const [orderId, productId] = Buffer.from(payload, "base64url")
    .toString()
    .split(".");
  return orderId && productId ? { orderId, productId } : null;
}

const refFor = (orderId: string, productId: string) =>
  `order:${orderId}:${productId}`;

/** What the review page shows for a link. Null for a bad or old link. */
export async function getReviewLink(
  token: string,
  secret: string,
): Promise<{
  productName: string;
  imageUrl: string | null;
  firstName: string;
  alreadyReviewed: boolean;
} | null> {
  const ids = readReviewLinkToken(token, secret);
  if (!ids) return null;
  const [order, product, existing, contact] = await Promise.all([
    prisma.order.findFirst({
      where: {
        id: ids.orderId,
        status: { in: ["DELIVERED", "RETURN_REQUESTED", "RETURNED"] },
        items: { some: { productVariant: { productId: ids.productId } } },
      },
      select: { id: true },
    }),
    prisma.product.findUnique({
      where: { id: ids.productId },
      select: {
        name: true,
        images: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          take: 1,
          select: { url: true },
        },
      },
    }),
    prisma.review.count({
      where: { externalRef: refFor(ids.orderId, ids.productId) },
    }),
    orderEmailAddress(ids.orderId),
  ]);
  if (!order || !product) return null;
  return {
    productName: product.name,
    imageUrl: product.images[0]?.url ?? null,
    firstName: (contact?.name ?? "").trim().split(/\s+/)[0] ?? "",
    alreadyReviewed: existing > 0,
  };
}

export type OrderReviewResult =
  | { ok: true }
  | { ok: false; reason: SiteReviewError | "BAD_LINK" | "ALREADY_REVIEWED" };

/** Saves a review from an emailed link: Verified, waiting for approval. */
export async function submitOrderReview(
  input: {
    token: string;
    rating: number;
    title?: string;
    body: string;
    name: string;
  },
  secret: string,
  consent: { version: string; ipAddress?: string },
): Promise<OrderReviewResult> {
  const ids = readReviewLinkToken(input.token, secret);
  if (!ids) return { ok: false, reason: "BAD_LINK" };
  const link = await getReviewLink(input.token, secret);
  if (!link) return { ok: false, reason: "BAD_LINK" };
  const contact = await orderEmailAddress(ids.orderId);
  const email = contact?.email ?? "";
  const problem = checkSiteReview({
    rating: input.rating,
    title: input.title,
    body: input.body,
    name: input.name,
    // The order's email; a placeholder passes the check when there's none.
    email: email || "no-email@onwei.in",
  });
  if (problem) return { ok: false, reason: problem };
  const ref = refFor(ids.orderId, ids.productId);
  // One review per product per order, even with two taps at once.
  const saved = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${ids.orderId} FOR UPDATE`;
    if ((await tx.review.count({ where: { externalRef: ref } })) > 0)
      return false;
    await tx.review.create({
      data: {
        targetType: "PRODUCT",
        productId: ids.productId,
        source: "EMAIL",
        rating: input.rating,
        title: input.title?.trim() || null,
        body: input.body.trim(),
        authorDisplay: input.name.trim(),
        email: email || null,
        isVerifiedPurchase: true,
        externalRef: ref,
        consentVersion: consent.version,
        ipAddress: consent.ipAddress ?? null,
      },
    });
    return true;
  });
  return saved ? { ok: true } : { ok: false, reason: "ALREADY_REVIEWED" };
}

/**
 * The daily job: emails every order delivered 5 or more days ago (and at
 * most 30) that hasn't been asked yet. Each order is claimed before sending,
 * so two runs at once never email twice. Returns how many were sent.
 */
export async function sendDueReviewRequests(
  secret: string,
  siteUrl: string,
  now: Date = new Date(),
): Promise<number> {
  const due = await prisma.order.findMany({
    where: {
      status: "DELIVERED",
      reviewRequestedAt: null,
      deletedAt: null,
      deliveredAt: {
        lte: new Date(now.getTime() - REVIEW_REQUEST_DAYS_AFTER_DELIVERY * DAY),
        gte: new Date(now.getTime() - GIVE_UP_DAYS * DAY),
      },
    },
    select: {
      id: true,
      orderNumber: true,
      items: {
        where: { freeReason: null },
        select: {
          productName: true,
          imageUrl: true,
          productVariant: { select: { productId: true } },
        },
      },
    },
    take: 50,
  });
  let sent = 0;
  for (const order of due) {
    const claimed = await prisma.order.updateMany({
      where: { id: order.id, reviewRequestedAt: null },
      data: { reviewRequestedAt: now },
    });
    if (claimed.count === 0) continue;
    const contact = await orderEmailAddress(order.id);
    if (!contact?.email) continue;
    const seen = new Set<string>();
    const items = order.items
      .filter((item) => {
        const id = item.productVariant.productId;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((item) => ({
        name: item.productName,
        imageUrl: item.imageUrl,
        reviewUrl: `${siteUrl}/review?t=${reviewLinkToken(order.id, item.productVariant.productId, secret)}`,
      }));
    if (items.length === 0) continue;
    if (
      await sendEmailSafely(
        contact.email,
        renderReviewRequestEmail({
          name: contact.name,
          orderNumber: order.orderNumber,
          items,
          siteUrl,
        }),
      )
    )
      sent++;
  }
  return sent;
}
