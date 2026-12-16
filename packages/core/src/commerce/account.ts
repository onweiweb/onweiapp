import { cashDueAtDoor } from "./paymentChoice";
import { UNPAID_CHECKOUT_WHERE } from "./unpaidCheckout";
import { shopperShipDate } from "../dates/ordinalDates";
import { prisma, type OrderStatus, type ReturnStatus } from "@onwei/database";
import { cleanVariantLabel } from "./variantLabel";
import { leadImageInclude, leadImageUrl } from "./leadImage";
import { toMinorUnits } from "../catalog/helpers";
import { INDIAN_STATES } from "../insiders/cardAddress";
import { validatePhone } from "../validation/phone";
import { getInsiderStatus, type InsiderStatus } from "./customerIdentity";
import type { AddressSnapshot } from "./orders";
import { getStoreSettings } from "./storeSettings";
import { getPreorderCampaign } from "../preorders/campaign";
import { ithinkTrackingUrl } from "../logistics/ithinkClient";

/** Everything the account page and checkout need about the customer. */
export interface AccountSummary {
  id: string;
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
  insider: InsiderStatus | null;
  /**
   * The email and phone from their Insider or waitlist signup, for the
   * profile to show when the account hasn't verified them yet.
   */
  signup: { email: string; phone: string } | null;
}

export async function getAccountSummary(
  customerId: string,
): Promise<AccountSummary | null> {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, deletedAt: null },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerifiedAt: true,
      phone: true,
      phoneVerifiedAt: true,
      status: true,
    },
  });
  if (!customer) return null;
  // Same rules as getCustomerIdentity, from the row already loaded (one
  // fewer trip to the database on every page).
  const identity =
    customer.status === "ACTIVE"
      ? {
          email:
            customer.emailVerifiedAt && customer.email
              ? customer.email.toLowerCase()
              : null,
          phone:
            customer.phoneVerifiedAt && customer.phone ? customer.phone : null,
        }
      : null;
  const [signup, insider] = identity
    ? await Promise.all([findSignupEntry(identity), getInsiderStatus(identity)])
    : [null, null];
  // Signing in only saves the email or phone, so an Insider's name lives on
  // their signup. Copy it across the first time (they can still edit it).
  let name = customer.name;
  if (!name && signup?.fullName) {
    name = signup.fullName.replace(/\s+/g, " ").trim().slice(0, 80) || null;
    if (name)
      await prisma.customer.updateMany({
        where: { id: customer.id, name: null },
        data: { name },
      });
  }
  return {
    id: customer.id,
    name,
    email: customer.email,
    emailVerified: Boolean(customer.emailVerifiedAt),
    phone: customer.phone,
    phoneVerified: Boolean(customer.phoneVerifiedAt),
    insider,
    signup: signup ? { email: signup.email, phone: signup.phone } : null,
  };
}

/**
 * The email on their latest order, for checkout when the account has none
 * and no signup matches (for example the email already belongs to another
 * account of theirs, so it couldn't be saved on this one).
 */
export async function lastOrderEmail(
  customerId: string,
): Promise<string | null> {
  const order = await prisma.order.findFirst({
    where: { customerId, contactEmail: { not: null }, deletedAt: null },
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    select: { contactEmail: true },
  });
  return order?.contactEmail ?? null;
}

/**
 * The order email for a shopper: the account's, else their Insider signup's,
 * else the one on their last order (owner, 2026-12-11: phone and WEI
 * sign-ins were asked again). Used by checkout and paying from the bag.
 */
export async function checkoutEmailFor(account: {
  id: string;
  email: string | null;
  signup: { email: string } | null;
}): Promise<string | null> {
  return (
    account.email ?? account.signup?.email ?? (await lastOrderEmail(account.id))
  );
}

/**
 * Paying straight from the bag (owner, 2026-12-16): the saved address an
 * order would go to (the default, else the newest) and the order email.
 * Null when signed out. Either part null means "go through checkout".
 */
export async function getQuickCheckout(customerId: string): Promise<{
  address: AddressView | null;
  email: string | null;
  name: string | null;
  phone: string | null;
} | null> {
  const [account, addresses] = await Promise.all([
    getAccountSummary(customerId),
    listAddresses(customerId),
  ]);
  if (!account) return null;
  return {
    address: addresses[0] ?? null,
    email: await checkoutEmailFor(account),
    name: account.name,
    phone: account.phoneVerified
      ? account.phone
      : (account.signup?.phone ?? null),
  };
}

/** Their waitlist or Insider signup, matched by a verified email or phone. */
async function findSignupEntry(identity: {
  email: string | null;
  phone: string | null;
}) {
  const or: { email?: string; phone?: string }[] = [];
  if (identity.email) or.push({ email: identity.email });
  if (identity.phone) or.push({ phone: identity.phone });
  if (or.length === 0) return null;
  return prisma.waitlistEntry.findFirst({
    where: { OR: or },
    orderBy: { submittedAt: "asc" },
    select: { fullName: true, email: true, phone: true },
  });
}

export async function updateCustomerName(
  customerId: string,
  name: string,
): Promise<{ ok: boolean }> {
  const clean = name.replace(/\s+/g, " ").trim();
  if (clean.length < 2 || clean.length > 80) return { ok: false };
  await prisma.customer.update({
    where: { id: customerId },
    data: { name: clean },
  });
  return { ok: true };
}

/**
 * Adds a verified email or phone to the signed-in account (after the code
 * was checked). Refused if another account already owns it.
 */
export async function linkVerifiedContact(
  customerId: string,
  channel: "EMAIL" | "SMS" | "WHATSAPP",
  identifier: string,
): Promise<{ ok: true } | { ok: false; reason: "TAKEN" }> {
  const isEmail = channel === "EMAIL";
  const owner = await prisma.customer.findFirst({
    where: isEmail ? { email: identifier } : { phone: identifier },
    select: { id: true },
  });
  if (owner && owner.id !== customerId) return { ok: false, reason: "TAKEN" };
  await prisma.customer.update({
    where: { id: customerId },
    data: isEmail
      ? { email: identifier, emailVerifiedAt: new Date() }
      : { phone: identifier, phoneVerifiedAt: new Date() },
  });
  return { ok: true };
}

// ---------------------------------------------------------------- addresses

export interface AddressView {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
}

export async function listAddresses(
  customerId: string,
): Promise<AddressView[]> {
  return prisma.address.findMany({
    where: { customerId, deletedAt: null, type: "SHIPPING" },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      line1: true,
      line2: true,
      city: true,
      state: true,
      postalCode: true,
      isDefault: true,
    },
  });
}

export type AddressField =
  "fullName" | "phone" | "line1" | "city" | "state" | "postalCode";

export interface AddressInput {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault?: boolean;
}

const PIN = /^[1-9]\d{5}$/;
const clean = (v: string | undefined) => (v ?? "").replace(/\s+/g, " ").trim();

export function validateAddress(
  input: AddressInput,
):
  | { ok: true; data: Omit<AddressView, "id" | "isDefault"> }
  | { ok: false; fields: AddressField[] } {
  const phone = validatePhone(input.phone, { allowInternational: false });
  const data = {
    fullName: clean(input.fullName),
    phone: phone.e164 ?? "",
    line1: clean(input.line1),
    line2: clean(input.line2) || null,
    city: clean(input.city),
    state: clean(input.state),
    postalCode: clean(input.postalCode).replace(/\s/g, ""),
  };
  const fields: AddressField[] = [];
  if (data.fullName.length < 2) fields.push("fullName");
  if (!phone.valid) fields.push("phone");
  if (data.line1.length < 3) fields.push("line1");
  if (data.city.length < 2) fields.push("city");
  if (!(INDIAN_STATES as readonly string[]).includes(data.state))
    fields.push("state");
  if (!PIN.test(data.postalCode)) fields.push("postalCode");
  return fields.length ? { ok: false, fields } : { ok: true, data };
}

export async function saveAddress(
  customerId: string,
  input: AddressInput,
  addressId?: string,
): Promise<
  | { ok: true; address: AddressView }
  | { ok: false; fields?: AddressField[]; reason?: "NOT_FOUND" }
> {
  const checked = validateAddress(input);
  if (!checked.ok) return { ok: false, fields: checked.fields };
  const existingCount = await prisma.address.count({
    where: { customerId, deletedAt: null },
  });
  const makeDefault = input.isDefault === true || existingCount === 0;

  const address = await prisma.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.address.updateMany({
        where: { customerId, isDefault: true },
        data: { isDefault: false },
      });
    }
    if (addressId) {
      const found = await tx.address.findFirst({
        where: { id: addressId, customerId, deletedAt: null },
      });
      if (!found) return null;
      return tx.address.update({
        where: { id: addressId },
        data: { ...checked.data, ...(makeDefault ? { isDefault: true } : {}) },
      });
    }
    return tx.address.create({
      data: {
        ...checked.data,
        customerId,
        type: "SHIPPING",
        country: "IN",
        isDefault: makeDefault,
      },
    });
  });
  if (!address) return { ok: false, reason: "NOT_FOUND" };
  return {
    ok: true,
    address: {
      id: address.id,
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      isDefault: address.isDefault,
    },
  };
}

/** Soft delete: past orders keep their own copy of the address. */
export async function deleteAddress(
  customerId: string,
  addressId: string,
): Promise<boolean> {
  const result = await prisma.address.updateMany({
    where: { id: addressId, customerId, deletedAt: null },
    data: { deletedAt: new Date(), isDefault: false },
  });
  if (result.count === 1) {
    const next = await prisma.address.findFirst({
      where: { customerId, deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (
      next &&
      !(await prisma.address.count({
        where: { customerId, deletedAt: null, isDefault: true },
      }))
    ) {
      await prisma.address.update({
        where: { id: next.id },
        data: { isDefault: true },
      });
    }
  }
  return result.count === 1;
}

// ------------------------------------------------------------------- orders

const CURRENT: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
];

export interface OrderListItem {
  orderNumber: string;
  status: OrderStatus;
  placedAt: Date;
  total: number;
  itemCount: number;
  firstItem: { name: string; imageUrl: string | null } | null;
  paymentMethod: "RAZORPAY" | "COD";
  isCurrent: boolean;
  /** Waiting for payment, still within the hold. */
  awaitingPayment: boolean;
  /** A pre-order (paid in full, ships when it's ready). */
  isPreorder: boolean;
}

export async function listCustomerOrders(
  customerId: string,
): Promise<OrderListItem[]> {
  const orders = await prisma.order.findMany({
    where: {
      customerId,
      deletedAt: null,
      // Never-paid online orders that lapsed are noise, not orders. That
      // includes ones whose hold ran out but the clean-up hasn't cancelled
      // yet (it runs every 15 minutes).
      NOT: [
        UNPAID_CHECKOUT_WHERE,
        { status: "PENDING", reservationExpiresAt: { lt: new Date() } },
      ],
    },
    orderBy: { placedAt: "desc" },
    take: 100,
    select: {
      orderNumber: true,
      status: true,
      placedAt: true,
      total: true,
      paymentMethod: true,
      reservationExpiresAt: true,
      kind: true,
      items: {
        select: {
          productName: true,
          imageUrl: true,
          quantity: true,
          freeReason: true,
        },
        orderBy: { id: "asc" },
      },
    },
  });
  const now = Date.now();
  return orders.map((order) => {
    // The order's face is a bought product with a photo, not a free gift
    // (a mystery box has no photo and showed "photo coming soon").
    const bought = order.items.filter((item) => !item.freeReason);
    const face =
      bought.find((item) => item.imageUrl) ?? bought[0] ?? order.items[0];
    return {
      orderNumber: order.orderNumber,
      status: order.status,
      placedAt: order.placedAt,
      total: toMinorUnits(order.total),
      // Items bought; free gifts aren't counted.
      itemCount: (bought.length ? bought : order.items).reduce(
        (sum, item) => sum + item.quantity,
        0,
      ),
      firstItem: face
        ? { name: face.productName, imageUrl: face.imageUrl }
        : null,
      paymentMethod: order.paymentMethod,
      isCurrent: CURRENT.includes(order.status),
      // PENDING always means an online payment (or advance) is open.
      awaitingPayment:
        order.status === "PENDING" &&
        (order.reservationExpiresAt?.getTime() ?? 0) > now,
      isPreorder: order.kind === "PREORDER",
    };
  });
}

export interface OrderDetailItem {
  id: string;
  productId: string;
  productName: string;
  variantLabel: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
  /** Units the customer can still ask to return now. */
  returnableQuantity: number;
  returnBlockedReason:
    | "NOT_DELIVERED"
    | "WINDOW_CLOSED"
    | "NOT_RETURNABLE"
    | "ALREADY_REQUESTED"
    | null;
  /** A free line (mystery box, Insider gift, free item), and why. */
  isFree: boolean;
  freeReason: string | null;
}

/** Set on pre-orders. Paise. */
export interface OrderPreorderInfo {
  tierLabel: string | null;
  /** The lap discount locked in, e.g. "Lap 1, 15% off". */
  lapText: string | null;
  expectedShipDate: Date | null;
}

export interface OrderDetail {
  orderNumber: string;
  status: OrderStatus;
  placedAt: Date;
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  paymentMethod: "RAZORPAY" | "COD";
  paymentLabel: string;
  contactEmail: string | null;
  contactPhone: string | null;
  address: AddressSnapshot | null;
  items: OrderDetailItem[];
  subtotal: number;
  discounts: { label: string; amount: number; freeShipping: boolean }[];
  shippingFee: number;
  codFee: number;
  total: number;
  /** Part payment: the advance asked online (0 otherwise). Paise. */
  codAdvance: number;
  /** Cash to pay at the door (0 for online orders). Paise. */
  payOnDelivery: number;
  trackingNumber: string | null;
  courierName: string | null;
  /** The courier's tracking page, when the parcel went through iThink. */
  trackingUrl: string | null;
  timeline: { status: OrderStatus; at: Date }[];
  returns: {
    id: string;
    productName: string;
    quantity: number;
    status: ReturnStatus;
    resolution: "REFUND" | "EXCHANGE";
    refundAmount: number | null;
    requestedAt: Date;
    rejectionReason: string | null;
    /** The courier pickup's tracking page, once a pickup is booked. */
    pickupTrackingUrl: string | null;
  }[];
  returnWindowEndsAt: Date | null;
  awaitingPayment: boolean;
  /** The customer can cancel it themselves (not shipped yet). */
  canCancel: boolean;
  /** When an unpaid online order's stock hold runs out. */
  holdExpiresAt: Date | null;
  preorder: OrderPreorderInfo | null;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  wallet: "Wallet",
  emi: "EMI",
};

export async function getCustomerOrder(
  customerId: string,
  orderNumber: string,
): Promise<OrderDetail | null> {
  const order = await prisma.order.findFirst({
    where: { customerId, orderNumber, deletedAt: null },
    include: {
      items: {
        orderBy: { id: "asc" },
        // Free gifts on older orders were saved without a photo: show the
        // product's current one.
        include: { productVariant: { include: leadImageInclude } },
      },
      discounts: true,
      payments: {
        where: { status: { in: ["SUCCESS", "REFUNDED"] } },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
      statusHistory: { orderBy: { createdAt: "asc" } },
      shipments: {
        where: { isCurrent: true },
        select: { awb: true },
        take: 1,
      },
      returnRequests: {
        include: {
          orderItem: { select: { productName: true } },
          shipments: {
            where: {
              isCurrent: true,
              awb: { not: null },
              status: { notIn: ["CANCELLED", "FAILED"] },
            },
            select: { awb: true },
            take: 1,
          },
        },
        orderBy: { requestedAt: "desc" },
      },
    },
  });
  if (!order) return null;
  const settings = await getStoreSettings();
  const windowEnds = order.deliveredAt
    ? new Date(
        order.deliveredAt.getTime() +
          settings.returnWindowDays * 24 * 60 * 60 * 1000,
      )
    : null;
  const windowOpen = windowEnds !== null && windowEnds.getTime() > Date.now();

  const items: OrderDetailItem[] = order.items.map((item) => {
    const requested = order.returnRequests
      .filter((r) => r.orderItemId === item.id && r.status !== "REJECTED")
      .reduce((sum, r) => sum + r.quantity, 0);
    const left = Math.max(0, item.quantity - requested);
    const returnable =
      item.isReturnable && (settings.returnSaleItems || !item.wasOnSale);
    let blocked: OrderDetailItem["returnBlockedReason"] = null;
    if (
      !order.deliveredAt ||
      !["DELIVERED", "RETURN_REQUESTED", "RETURNED"].includes(order.status)
    )
      blocked = "NOT_DELIVERED";
    else if (!returnable) blocked = "NOT_RETURNABLE";
    else if (!windowOpen) blocked = "WINDOW_CLOSED";
    else if (left === 0) blocked = "ALREADY_REQUESTED";
    return {
      id: item.id,
      productId: item.productVariant.productId,
      productName: item.productName,
      variantLabel: cleanVariantLabel(item.variantLabel),
      imageUrl:
        item.imageUrl ??
        (item.isFree ? leadImageUrl(item.productVariant) : null),
      quantity: item.quantity,
      unitPrice: toMinorUnits(item.unitPrice),
      total: toMinorUnits(item.totalAmount),
      returnableQuantity: blocked || item.isFree ? 0 : left,
      returnBlockedReason: item.isFree ? "NOT_RETURNABLE" : blocked,
      isFree: item.isFree,
      freeReason: item.freeReason,
    };
  });

  let preorder: OrderPreorderInfo | null = null;
  if (order.kind === "PREORDER") {
    const campaign = order.preorderCampaignId
      ? await getPreorderCampaign(order.preorderCampaignId)
      : null;
    preorder = {
      tierLabel: order.preorderTierLabel,
      lapText:
        order.discounts.find((d) => d.kind === "PREORDER")?.label ??
        order.preorderTierLabel,
      // Shopper pages and messages: never a date already gone.
      expectedShipDate: shopperShipDate(campaign?.expectedShipDate),
    };
  }

  const payment = order.payments[0];
  const codAdvance = toMinorUnits(order.codAdvance);
  const paymentLabel =
    order.paymentMethod === "COD" && codAdvance > 0
      ? order.codCollectedAt
        ? "Part payment (paid)"
        : order.paidAt
          ? "Part payment, rest on delivery"
          : "Part payment, advance not paid"
      : order.paymentMethod === "COD"
        ? order.codCollectedAt
          ? "Cash on delivery (paid)"
          : "Cash on delivery"
        : payment
          ? (PAYMENT_METHOD_LABELS[payment.method ?? ""] ?? "Paid online")
          : "Not paid yet";

  // One entry per status, the first time it was reached.
  const timeline: { status: OrderStatus; at: Date }[] = [];
  for (const entry of order.statusHistory) {
    if (!timeline.some((t) => t.status === entry.status))
      timeline.push({ status: entry.status, at: entry.createdAt });
  }

  return {
    orderNumber: order.orderNumber,
    status: order.status,
    placedAt: order.placedAt,
    paidAt: order.paidAt,
    shippedAt: order.shippedAt,
    deliveredAt: order.deliveredAt,
    paymentMethod: order.paymentMethod,
    paymentLabel,
    contactEmail: order.contactEmail,
    contactPhone: order.contactPhone,
    address:
      (order.shippingAddressSnapshot as unknown as AddressSnapshot | null) ??
      null,
    items,
    subtotal: toMinorUnits(order.subtotal),
    discounts: order.discounts.map((d) => ({
      label: d.label,
      amount: toMinorUnits(d.amount),
      freeShipping: d.freeShipping,
    })),
    shippingFee: toMinorUnits(order.shippingTotal),
    codFee: toMinorUnits(order.codFee),
    total: toMinorUnits(order.total),
    codAdvance,
    payOnDelivery: cashDueAtDoor({
      paymentMethod: order.paymentMethod,
      total: toMinorUnits(order.total),
      codAdvance,
    }),
    trackingNumber: order.trackingNumber,
    courierName: order.courierName,
    trackingUrl:
      order.trackingNumber && order.shipments[0]?.awb === order.trackingNumber
        ? ithinkTrackingUrl(order.trackingNumber)
        : null,
    timeline,
    returns: order.returnRequests.map((r) => ({
      id: r.id,
      productName: r.orderItem.productName,
      quantity: r.quantity,
      status: r.status,
      resolution: r.resolution,
      refundAmount: r.refundAmount ? toMinorUnits(r.refundAmount) : null,
      requestedAt: r.requestedAt,
      rejectionReason: r.rejectionReason,
      pickupTrackingUrl: r.shipments[0]?.awb
        ? ithinkTrackingUrl(r.shipments[0].awb)
        : null,
    })),
    returnWindowEndsAt: windowEnds,
    awaitingPayment:
      order.status === "PENDING" &&
      (order.reservationExpiresAt?.getTime() ?? 0) > Date.now(),
    canCancel: order.status === "CONFIRMED" || order.status === "PACKED",
    holdExpiresAt: order.reservationExpiresAt ?? null,
    preorder,
  };
}

/** For order emails: the order as the customer sees it, found by id. */
export async function getOrderDetailById(
  orderId: string,
): Promise<(OrderDetail & { customerName: string | null }) | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      customerId: true,
      orderNumber: true,
      customer: { select: { name: true } },
    },
  });
  if (!order) return null;
  const detail = await getCustomerOrder(order.customerId, order.orderNumber);
  return detail ? { ...detail, customerName: order.customer.name } : null;
}
