import { prisma } from "@onwei/database";
import { getProductDisplayPrices } from "../catalog/productPage";
import { toMinorUnits } from "../catalog/helpers";
import {
  buildEventPayload,
  sendMetaRequest,
  splitName,
  type MetaUserInput,
} from "./metaConversions";
import {
  getMetaSettings,
  prismaMetaStore,
  type MetaEventStore,
} from "./metaLog";
import type { MetaAdsContext } from "./metaPurchase";
import { metaProductData, type MetaCustomData } from "./metaShop";

// Our server's copy of each shop event (Conversions API). The browser pixel
// sends the same event with the same id and Meta keeps one, so an event
// blocked in the browser (ad blockers, iPhone privacy, Instagram's browser)
// still reaches Meta. Every server event goes through sendMetaEvent.

export type MetaEventName =
  | "PageView"
  | "ViewContent"
  | "Search"
  | "AddToCart"
  | "InitiateCheckout"
  | "AddPaymentInfo"
  | "Purchase"
  | "Lead"
  | "CompleteRegistration"
  | "Contact"
  | "OrderDelivered"
  | "OrderCancelled";

export interface MetaEventInput {
  eventName: MetaEventName;
  eventId: string;
  /** Browser details. Null when the shopper declined ad cookies: nothing goes. */
  context: MetaAdsContext | null;
  user?: MetaUserInput;
  customData?: MetaCustomData | Record<string, unknown>;
  now?: Date;
  /** "website" for things a shopper did, "system_generated" for later steps. */
  actionSource?: "website" | "system_generated";
}

export interface MetaSendDeps {
  fetch?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  /** Where sends are recorded (admin, Meta tracking). Null: not recorded. */
  store?: MetaEventStore | null;
  /** The staff test code (admin), for events from a test browser. */
  testCode?: () => Promise<string | null>;
}

/**
 * Sends one event to Meta and records it (admin, Meta tracking; failed sends
 * are tried again by the hourly job). An event that already reached Meta is
 * not sent twice. Events from a browser opened with the test link carry the
 * staff test code, so they show in Meta's Test events and never count for
 * ads. Never throws; false when it didn't go.
 */
export async function sendMetaEvent(
  input: MetaEventInput,
  deps: MetaSendDeps = {},
): Promise<boolean> {
  if (!input.context || !input.eventId) return false;
  const store = deps.store === undefined ? prismaMetaStore : deps.store;
  try {
    const { context } = input;
    if (store && (await store.alreadySent(input.eventName, input.eventId)))
      return true;
    const env = deps.env ?? process.env;
    const testCode = context.test
      ? ((await (deps.testCode ?? defaultTestCode)()) ??
        (env.META_TEST_EVENT_CODE?.trim() || null))
      : env.META_TEST_EVENT_CODE?.trim() || null;
    const payload = buildEventPayload(
      input.eventName,
      {
        ...input.user,
        eventId: input.eventId,
        ip: context.ip,
        userAgent: context.userAgent,
        fbp: context.fbp,
        fbc: context.fbc,
        sourceUrl: context.sourceUrl,
        now: input.now,
        customData: input.customData,
        actionSource: input.actionSource,
      },
      testCode ?? undefined,
    );
    const result = await sendMetaRequest(payload, deps);
    if (store)
      await store.record({
        eventName: input.eventName,
        eventId: input.eventId,
        payload,
        result,
        test: Boolean(testCode),
      });
    return result.ok;
  } catch (error) {
    console.error("[meta] event failed", input.eventName, error);
    return false;
  }
}

async function defaultTestCode(): Promise<string | null> {
  return (await getMetaSettings()).testEventCode;
}

/**
 * What we know about a signed-in shopper, for Meta to match them to an ad
 * click: email, phone, name and the saved address's city, state and PIN.
 * All hashed before sending. Empty for guests.
 */
export async function metaUserForCustomer(
  customerId: string | null | undefined,
): Promise<MetaUserInput> {
  if (!customerId) return {};
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        email: true,
        phone: true,
        name: true,
        addresses: {
          where: { deletedAt: null },
          orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
          take: 1,
          select: {
            fullName: true,
            phone: true,
            city: true,
            state: true,
            postalCode: true,
            country: true,
          },
        },
      },
    });
    if (!customer) return { externalId: customerId };
    const address = customer.addresses[0];
    return {
      email: customer.email,
      phone: customer.phone ?? (address?.phone || null),
      ...splitName(customer.name ?? address?.fullName),
      city: address?.city ?? null,
      state: address?.state ?? null,
      zip: address?.postalCode ?? null,
      country: address?.country ?? "IN",
      externalId: customerId,
    };
  } catch (error) {
    console.error("[meta] customer lookup failed", error);
    return { externalId: customerId };
  }
}

/** A product's view at the lowest price a shopper sees today. */
export async function metaProductView(
  productId: string,
): Promise<MetaCustomData | null> {
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      status: "ACTIVE",
      deletedAt: null,
      giftOnly: false,
    },
    select: {
      id: true,
      name: true,
      categoryId: true,
      variants: {
        where: { status: "ACTIVE" },
        select: { id: true, price: true, compareAtPrice: true },
      },
    },
  });
  if (!product || product.variants.length === 0) return null;
  const prices = await getProductDisplayPrices({
    id: product.id,
    categoryId: product.categoryId,
    variants: product.variants.map((v) => ({
      id: v.id,
      priceMinorUnits: toMinorUnits(v.price),
      compareAtPriceMinorUnits: v.compareAtPrice
        ? toMinorUnits(v.compareAtPrice)
        : null,
    })),
  });
  const lowest = Math.min(...Object.values(prices).map((p) => p.selling));
  return metaProductData({ id: product.id, name: product.name, price: lowest });
}
