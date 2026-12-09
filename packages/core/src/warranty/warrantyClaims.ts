import { prisma } from "@onwei/database";
import type { WarrantyClaimStatus } from "@onwei/database";
import { istDayRange } from "../admin/listFilters";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import { createLazyLimiter } from "../rateLimit/lazyLimiter";
import { isValidEmail } from "../validation/email";
import { validatePhone } from "../validation/phone";

// Warranty claim form on /warranty (owner, 2026-12-10) and the admin
// Warranty claims page.

export const WARRANTY_LIMITS = {
  name: 100,
  email: 200,
  orderNumber: 40,
  issue: 3000,
  media: 5,
  /** Biggest photo or video a shopper can upload, in bytes. */
  fileBytes: 50 * 1024 * 1024,
} as const;

export const WARRANTY_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const;

/** Uploads land here in Blob storage; nothing else is accepted on a claim. */
export const WARRANTY_UPLOAD_PREFIX = "warranty/";

export type WarrantyField =
  | "fullName"
  | "email"
  | "phone"
  | "productId"
  | "orderNumber"
  | "issue"
  | "media";

export interface WarrantyInput {
  fullName: string;
  email: string;
  phone: string;
  productId: string;
  orderNumber: string;
  issue: string;
  mediaUrls: string[];
}

export type WarrantyValidation =
  | {
      ok: true;
      value: {
        fullName: string;
        email: string;
        phone: string;
        productId: string;
        orderNumber: string;
        issue: string | null;
        mediaUrls: string[];
      };
    }
  | { ok: false; errors: Partial<Record<WarrantyField, string>> };

/** True for a file this site uploaded for a warranty claim. */
export function isWarrantyMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".public.blob.vercel-storage.com") &&
      parsed.pathname.startsWith(`/${WARRANTY_UPLOAD_PREFIX}`)
    );
  } catch {
    return false;
  }
}

/** Plain-language checks, shared by the form and the API route. */
export function validateWarrantyInput(
  input: WarrantyInput,
): WarrantyValidation {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const phoneRaw = input.phone.trim();
  const productId = input.productId.trim();
  const orderNumber = input.orderNumber
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  const issue = input.issue.trim();
  const mediaUrls = input.mediaUrls.map((u) => u.trim()).filter(Boolean);
  const errors: Partial<Record<WarrantyField, string>> = {};

  if (!fullName) errors.fullName = "Tell us your name.";
  else if (fullName.length > WARRANTY_LIMITS.name)
    errors.fullName = "That name is a bit long.";
  if (!email) errors.email = "Add your email so we can reply.";
  else if (email.length > WARRANTY_LIMITS.email || !isValidEmail(email))
    errors.email = "That email doesn't look right.";
  let phone = "";
  if (!phoneRaw) errors.phone = "Add your phone number.";
  else {
    const checked = validatePhone(phoneRaw, { allowInternational: true });
    if (!checked.valid || !checked.e164)
      errors.phone = "That phone number doesn't look right.";
    else phone = checked.e164;
  }
  if (!productId) errors.productId = "Pick the product.";
  if (!orderNumber) errors.orderNumber = "Add your order ID.";
  else if (orderNumber.length > WARRANTY_LIMITS.orderNumber)
    errors.orderNumber = "That order ID is a bit long.";
  if (issue.length > WARRANTY_LIMITS.issue)
    errors.issue = `Keep it under ${WARRANTY_LIMITS.issue} characters.`;
  if (mediaUrls.length > WARRANTY_LIMITS.media)
    errors.media = `Add up to ${WARRANTY_LIMITS.media} photos or videos.`;
  else if (mediaUrls.some((url) => !isWarrantyMediaUrl(url)))
    errors.media = "Upload the photos again, one of them didn't come through.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      fullName,
      email,
      phone,
      productId,
      orderNumber,
      issue: issue || null,
      mediaUrls,
    },
  };
}

const limiter = createLazyLimiter({
  limit: 10,
  window: "10 m",
  prefix: "warranty",
});

/** 10 claims or uploads per 10 minutes per IP. */
export async function checkWarrantyRateLimit(
  identifier: string,
): Promise<{ allowed: boolean }> {
  return { allowed: await limiter.check(identifier) };
}

/** Products a claim can be for: everything on sale (not gifts). */
export async function listWarrantyProducts(): Promise<
  { id: string; name: string }[]
> {
  return prisma.product.findMany({
    where: { deletedAt: null, status: "ACTIVE", giftOnly: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** Saves a checked claim. Null when the product isn't one we sell. */
export async function saveWarrantyClaim(
  value: Extract<WarrantyValidation, { ok: true }>["value"],
): Promise<{ id: string; productName: string } | null> {
  const product = await prisma.product.findFirst({
    where: { id: value.productId, deletedAt: null, giftOnly: false },
    select: { name: true },
  });
  if (!product) return null;
  const row = await prisma.warrantyClaim.create({
    data: { ...value, productName: product.name },
    select: { id: true },
  });
  return { id: row.id, productName: product.name };
}

export interface WarrantyClaimRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  productName: string;
  orderNumber: string;
  issue: string | null;
  mediaUrls: string[];
  status: WarrantyClaimStatus;
  staffNote: string | null;
  createdAt: Date;
  /** The order's id when the order ID matches one of ours. */
  orderId: string | null;
}

export interface WarrantyClaimFilters {
  statuses?: WarrantyClaimStatus[];
  productName?: string;
  /** Name, email, phone, order ID or words in the issue. */
  search?: string;
  /** India dates (YYYY-MM-DD), inclusive. */
  from?: string;
  to?: string;
}

/** Newest first. Pass the admin pager's skip/take (it asks for one extra). */
export async function listWarrantyClaims(
  input: WarrantyClaimFilters & { skip: number; take: number },
): Promise<WarrantyClaimRow[]> {
  const search = input.search?.trim();
  const sent = istDayRange(input.from, input.to);
  const rows = await prisma.warrantyClaim.findMany({
    where: {
      ...(input.statuses?.length ? { status: { in: input.statuses } } : {}),
      ...(input.productName ? { productName: input.productName } : {}),
      ...(sent ? { createdAt: sent } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { phone: { contains: search.replace(/\s+/g, "") } },
              { orderNumber: { contains: search, mode: "insensitive" } },
              { issue: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: input.skip,
    take: input.take,
  });
  const orders = await prisma.order.findMany({
    where: {
      orderNumber: { in: [...new Set(rows.map((r) => r.orderNumber))] },
    },
    select: { id: true, orderNumber: true },
  });
  const orderIds = new Map(orders.map((o) => [o.orderNumber, o.id]));
  return rows.map((row) => ({
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    productName: row.productName,
    orderNumber: row.orderNumber,
    issue: row.issue,
    mediaUrls: row.mediaUrls,
    status: row.status,
    staffNote: row.staffNote,
    createdAt: row.createdAt,
    orderId: orderIds.get(row.orderNumber) ?? null,
  }));
}

export async function countNewWarrantyClaims(): Promise<number> {
  return prisma.warrantyClaim.count({ where: { status: "NEW" } });
}

/** Product names that have claims, for the admin filter. */
export async function listWarrantyClaimProducts(): Promise<string[]> {
  const rows = await prisma.warrantyClaim.findMany({
    distinct: ["productName"],
    select: { productName: true },
    orderBy: { productName: "asc" },
  });
  return rows.map((r) => r.productName);
}

/**
 * Moves a claim to a new status with an optional note. Compare-and-set on
 * the status staff saw, with an audit row in the same transaction.
 */
export async function setWarrantyClaimStatus(
  id: string,
  change: {
    from: WarrantyClaimStatus;
    to: WarrantyClaimStatus;
    staffNote?: string | null;
  },
  actor: AuditActor,
): Promise<{ ok: boolean }> {
  return prisma.$transaction(async (tx) => {
    const changed = await tx.warrantyClaim.updateMany({
      where: { id, status: change.from },
      data: {
        status: change.to,
        handledByStaffId: actor.staffUserId,
        ...(change.staffNote !== undefined
          ? { staffNote: change.staffNote?.trim() || null }
          : {}),
      },
    });
    if (changed.count === 0) return { ok: false };
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "warrantyClaim.status",
        entityType: "WarrantyClaim",
        entityId: id,
        beforeState: { status: change.from },
        afterState: { status: change.to, staffNote: change.staffNote ?? null },
      },
      tx,
    );
    return { ok: true };
  });
}
