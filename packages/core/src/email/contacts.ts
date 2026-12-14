import { prisma } from "@onwei/database";
import { REAL_ORDER_WHERE } from "../commerce/orderBoard";
import type {
  EmailContactFilter,
  EmailContactRow,
  EmailKind,
  EmailSelection,
} from "./campaignShared";

/**
 * Everyone an admin Email can go to (owner, 2026-12-14): approved Insiders,
 * customers and newsletter subscribers, one row per email address
 * (lowercased). Someone in two or three lists is one row with each part.
 *
 * All three lists are read whole and merged here, like WhatsApp contacts
 * (hundreds to low thousands of people). Move the merge into a database
 * view if they grow far past that.
 */
export interface EmailContact {
  /** Lowercased email address. */
  key: string;
  name: string;
  /** Unsubscribed from an admin Email link. */
  suppressed: boolean;
  insider: {
    id: string;
    code: string | null;
    joinedAt: Date;
    unsubscribed: boolean;
  } | null;
  customer: {
    id: string;
    joinedAt: Date;
    orders: number;
    preorders: number;
  } | null;
  subscriber: {
    id: string;
    joinedAt: Date;
    /** Ticked the box on a signup form (proof of consent recorded). */
    consented: boolean;
    unsubscribed: boolean;
  } | null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function loadEmailContacts(
  emails?: string[],
): Promise<EmailContact[]> {
  const keys = emails?.map(normalizeEmail);
  const only = keys
    ? { email: { in: keys, mode: "insensitive" as const } }
    : {};
  const [insiders, customers, subscribers, suppressed] = await Promise.all([
    prisma.waitlistEntry.findMany({
      where: { status: "APPROVED", ...only },
      select: {
        id: true,
        fullName: true,
        email: true,
        insiderCode: true,
        submittedAt: true,
        unsubscribedAt: true,
      },
    }),
    prisma.customer.findMany({
      where: {
        deletedAt: null,
        ...(keys ? only : { email: { not: null } }),
      },
      select: { id: true, name: true, email: true, createdAt: true },
    }),
    prisma.newsletterSubscriber.findMany({
      where: only,
      select: {
        id: true,
        email: true,
        subscribedAt: true,
        consentVersion: true,
        unsubscribedAt: true,
      },
    }),
    prisma.emailSuppression.findMany({
      where: keys ? { email: { in: keys } } : {},
      select: { email: true },
    }),
  ]);
  const customerIds = customers.map((c) => c.id);
  const orders = customerIds.length
    ? await prisma.order.groupBy({
        by: ["customerId", "kind"],
        where: { ...REAL_ORDER_WHERE, customerId: { in: customerIds } },
        _count: { _all: true },
      })
    : [];
  const orderCount = new Map<string, number>();
  const preorderCount = new Map<string, number>();
  for (const o of orders) {
    orderCount.set(
      o.customerId,
      (orderCount.get(o.customerId) ?? 0) + o._count._all,
    );
    if (o.kind === "PREORDER") preorderCount.set(o.customerId, o._count._all);
  }
  const blocked = new Set(suppressed.map((s) => s.email));

  const byEmail = new Map<string, EmailContact>();
  const row = (email: string, name: string): EmailContact => {
    const key = normalizeEmail(email);
    let contact = byEmail.get(key);
    if (!contact) {
      contact = {
        key,
        name: "",
        suppressed: blocked.has(key),
        insider: null,
        customer: null,
        subscriber: null,
      };
      byEmail.set(key, contact);
    }
    if (!contact.name && name.trim()) contact.name = name.trim();
    return contact;
  };
  for (const r of insiders) {
    row(r.email, r.fullName).insider = {
      id: r.id,
      code: r.insiderCode,
      joinedAt: r.submittedAt,
      unsubscribed: Boolean(r.unsubscribedAt),
    };
  }
  for (const r of customers) {
    if (!r.email) continue;
    row(r.email, r.name ?? "").customer = {
      id: r.id,
      joinedAt: r.createdAt,
      orders: orderCount.get(r.id) ?? 0,
      preorders: preorderCount.get(r.id) ?? 0,
    };
  }
  for (const r of subscribers) {
    row(r.email, "").subscriber = {
      id: r.id,
      joinedAt: r.subscribedAt,
      consented: Boolean(r.consentVersion),
      unsubscribed: Boolean(r.unsubscribedAt),
    };
  }
  return [...byEmail.values()];
}

/** When they first showed up, in any of the three lists. */
export function emailContactJoinedAt(contact: EmailContact): Date {
  const dates = [
    contact.insider?.joinedAt,
    contact.customer?.joinedAt,
    contact.subscriber?.joinedAt,
  ].filter((d): d is Date => Boolean(d));
  return new Date(Math.min(...dates.map((d) => d.getTime())));
}

/**
 * Offers and news: Insiders and subscribers who ticked the signup box, and
 * nobody who unsubscribed anywhere (an Insider email, the newsletter, or an
 * admin Email link). Customers alone haven't agreed to marketing email.
 */
export function emailMarketingAllowed(contact: EmailContact): boolean {
  if (contact.suppressed) return false;
  if (contact.insider?.unsubscribed || contact.subscriber?.unsubscribed) {
    return false;
  }
  return Boolean(contact.insider) || Boolean(contact.subscriber?.consented);
}

/** About their order or membership: Insiders and anyone who bought. */
export function emailServiceAllowed(contact: EmailContact): boolean {
  return Boolean(contact.insider) || (contact.customer?.orders ?? 0) > 0;
}

export function emailAllowed(contact: EmailContact, kind: EmailKind): boolean {
  return kind === "MARKETING"
    ? emailMarketingAllowed(contact)
    : emailServiceAllowed(contact);
}

function istDayStart(day: string | undefined): Date | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T00:00:00+05:30`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The filter staff set on the people list. Pure, so it's easy to test. */
export function emailContactMatches(
  contact: EmailContact,
  filter: EmailContactFilter,
): boolean {
  const orders = contact.customer?.orders ?? 0;
  switch (filter.group) {
    case "insiders":
      if (!contact.insider) return false;
      break;
    case "customers":
      if (contact.insider || !contact.customer) return false;
      break;
    case "bought":
      if (orders === 0) return false;
      break;
    case "notBought":
      if (!contact.customer || orders > 0) return false;
      break;
    case "preorder":
      if (!contact.customer?.preorders) return false;
      break;
    case "subscribers":
      if (!contact.subscriber) return false;
      break;
    default:
      break;
  }
  const joined = emailContactJoinedAt(contact).getTime();
  const from = istDayStart(filter.from);
  const toStart = istDayStart(filter.to);
  if (from && joined < from.getTime()) return false;
  if (toStart && joined >= toStart.getTime() + 86_400_000) return false;
  const q = filter.q?.trim().toLowerCase();
  if (q) {
    const hit =
      contact.name.toLowerCase().includes(q) ||
      contact.key.includes(q) ||
      contact.insider?.code?.toLowerCase() === q;
    if (!hit) return false;
  }
  return true;
}

/** Newest first, then by address so pages never shuffle. */
function sortContacts(list: EmailContact[]): EmailContact[] {
  return list.sort(
    (a, b) =>
      emailContactJoinedAt(b).getTime() - emailContactJoinedAt(a).getTime() ||
      a.key.localeCompare(b.key),
  );
}

export function toEmailContactRow(contact: EmailContact): EmailContactRow {
  return {
    key: contact.key,
    name: contact.name,
    email: contact.key,
    insider: Boolean(contact.insider),
    customer: Boolean(contact.customer),
    subscriber: Boolean(contact.subscriber),
    insiderCode: contact.insider?.code ?? null,
    orders: contact.customer?.orders ?? 0,
    offersOk: emailMarketingAllowed(contact),
    joinedAt: emailContactJoinedAt(contact).toISOString(),
  };
}

/** One page of the people list, plus how many match in total. */
export async function listEmailContacts(input: {
  filter: EmailContactFilter;
  page: number;
  pageSize: number;
}): Promise<{ rows: EmailContactRow[]; total: number }> {
  const all = sortContacts(
    (await loadEmailContacts()).filter((c) =>
      emailContactMatches(c, input.filter),
    ),
  );
  const start = (Math.max(1, input.page) - 1) * input.pageSize;
  return {
    rows: all.slice(start, start + input.pageSize).map(toEmailContactRow),
    total: all.length,
  };
}

/** The people a selection stands for, newest first. */
export async function resolveEmailSelection(
  selection: EmailSelection,
): Promise<EmailContact[]> {
  if (selection.mode === "picked") {
    const keys = [...new Set(selection.keys.map(normalizeEmail))];
    return sortContacts(keys.length ? await loadEmailContacts(keys) : []);
  }
  const except = new Set((selection.except ?? []).map(normalizeEmail));
  return sortContacts(
    (await loadEmailContacts()).filter(
      (c) => !except.has(c.key) && emailContactMatches(c, selection.filter),
    ),
  );
}
