import type { Prisma } from "@onwei/database";
import { describeSource } from "./sourceLabels";

/**
 * Where a purchase came from, on admin Orders (owner, 2026-12-18: the client
 * wants each order's source). Read from the buying visit's link tags and the
 * site that sent the shopper, saved on the order when it was placed.
 */

export const ORDER_SOURCE_GROUPS = [
  "instagram",
  "facebook",
  "google",
  "whatsapp",
  "direct",
  "other",
] as const;
export type OrderSourceGroup = (typeof ORDER_SOURCE_GROUPS)[number];

export const ORDER_SOURCE_LABELS: Record<OrderSourceGroup, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  whatsapp: "WhatsApp",
  direct: "Direct or unknown",
  other: "Other",
};

// utm_source values per group (Meta's own tags are ig and fb), and the
// sites that send visitors when there's no tag.
const UTM: Record<Exclude<OrderSourceGroup, "direct" | "other">, string[]> = {
  instagram: ["instagram", "ig"],
  facebook: ["facebook", "fb", "meta", "an", "msg"],
  google: ["google"],
  whatsapp: ["whatsapp", "wa"],
};
const HOSTS: Record<Exclude<OrderSourceGroup, "direct" | "other">, string[]> = {
  instagram: ["instagram.com"],
  facebook: ["facebook.com", "fb.com", "fb.me"],
  google: ["google."],
  whatsapp: ["whatsapp.com", "wa.me"],
};
const OWN_HOST = "onwei.in";

export interface OrderSourceFields {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  referrerHost: string | null;
  landingPage: string | null;
}

/** Which group an order's source falls in. */
export function orderSourceGroup(order: OrderSourceFields): OrderSourceGroup {
  const utm = order.utmSource?.trim().toLowerCase();
  const named = Object.keys(UTM) as (keyof typeof UTM)[];
  if (utm) return named.find((group) => UTM[group].includes(utm)) ?? "other";
  const host = order.referrerHost
    ?.trim()
    .toLowerCase()
    .replace(/^www\./, "");
  if (!host || host === OWN_HOST || host.endsWith(`.${OWN_HOST}`))
    return "direct";
  return (
    named.find((group) => HOSTS[group].some((h) => host.includes(h))) ?? "other"
  );
}

/** The plain words staff see, e.g. "Instagram story" or "google.com". */
export function orderSourceLabel(order: OrderSourceFields): string {
  const utm = order.utmSource?.trim().toLowerCase();
  // Meta's short tags read as their app names.
  const source =
    utm === "ig"
      ? "instagram"
      : utm === "fb" || utm === "meta"
        ? "facebook"
        : (order.utmSource ?? null);
  const medium = order.utmMedium?.trim().toLowerCase();
  const paid =
    medium &&
    ["paid", "cpc", "ppc", "paid_social", "paidsocial"].includes(medium);
  const label = describeSource({
    utmSource: source,
    utmMedium: paid ? null : order.utmMedium,
    referrerHost: order.referrerHost,
    ownHost: OWN_HOST,
  });
  return paid ? `${label} ad` : label;
}

/** The database filter for one group (same rules as orderSourceGroup). */
export function orderSourceWhere(
  group: OrderSourceGroup,
): Prisma.OrderWhereInput {
  const named = Object.keys(UTM) as (keyof typeof UTM)[];
  const noTag: Prisma.OrderWhereInput = {
    OR: [{ utmSource: null }, { utmSource: "" }],
  };
  // Every test is written so an empty value gives "no", never "unknown":
  // SQL drops rows whose answer is unknown, and "Other" (everything that is
  // NOT in a group) would then lose orders with nothing saved.
  const inGroup = (g: keyof typeof UTM): Prisma.OrderWhereInput => ({
    OR: [
      {
        AND: [
          { utmSource: { not: null } },
          { utmSource: { in: UTM[g], mode: "insensitive" } },
        ],
      },
      {
        AND: [
          noTag,
          { referrerHost: { not: null } },
          {
            OR: HOSTS[g].map((h) => ({
              referrerHost: { contains: h, mode: "insensitive" as const },
            })),
          },
        ],
      },
    ],
  });
  if (group === "direct")
    return {
      AND: [
        noTag,
        {
          OR: [
            { referrerHost: null },
            { referrerHost: "" },
            { referrerHost: { endsWith: OWN_HOST, mode: "insensitive" } },
          ],
        },
      ],
    };
  if (group === "other")
    return {
      NOT: [...named.map(inGroup), orderSourceWhere("direct")],
    };
  return inGroup(group);
}
