import { prisma } from "@onwei/database";
import { istSheetDateTime } from "../dates/istFormat";
import type { Prisma } from "@onwei/database";
import type {
  ListWaitlistEntriesInput,
  ListWaitlistEntriesResult,
  WaitlistMemberFilters,
  WaitlistStats,
} from "./types";
import { istDayRange } from "../admin/listFilters";

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

/** Prisma condition for Insiders > Members with these filters (members only). */
export function waitlistMemberWhere(
  filters: WaitlistMemberFilters = {},
): Prisma.WaitlistEntryWhereInput {
  const search = filters.search?.trim();
  const joined = istDayRange(filters.from, filters.to);
  const and: Prisma.WaitlistEntryWhereInput[] = [];
  if (search) {
    const digits = search.replace(/\s+/g, "");
    and.push({
      OR: [
        { fullName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: digits } },
        { insiderCode: { equals: digits.toUpperCase() } },
        { city: { contains: search, mode: "insensitive" } },
      ],
    });
  }
  if (filters.fitness === "none") and.push({ movementFlex: null });
  if (filters.fitness === "low") and.push({ movementFlex: { lte: 33 } });
  if (filters.fitness === "mid")
    and.push({ movementFlex: { gte: 34, lte: 66 } });
  if (filters.fitness === "high") and.push({ movementFlex: { gte: 67 } });
  if (filters.linkSource === "direct") and.push({ utmSource: null });
  else if (filters.linkSource) and.push({ utmSource: filters.linkSource });
  if (filters.address === "yes") and.push({ cardAddress: { isNot: null } });
  if (filters.address === "no") and.push({ cardAddress: { is: null } });
  if (filters.emails === "on") and.push({ unsubscribedAt: null });
  if (filters.emails === "off") and.push({ unsubscribedAt: { not: null } });
  if (joined) and.push({ submittedAt: joined });
  return { status: "APPROVED", ...(and.length ? { AND: and } : {}) };
}

/** Every link source members came from, for the filter dropdown. */
export async function listWaitlistLinkSources(): Promise<string[]> {
  const rows = await prisma.waitlistEntry.groupBy({
    by: ["utmSource"],
    where: { status: "APPROVED", utmSource: { not: null } },
    orderBy: { utmSource: "asc" },
  });
  return rows.flatMap((r) => (r.utmSource ? [r.utmSource] : []));
}

export async function listWaitlistEntries(
  input: ListWaitlistEntriesInput = {},
): Promise<ListWaitlistEntriesResult> {
  const pageSize = Math.min(input.pageSize ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const page = Math.max(input.page ?? 1, 1);
  const where = waitlistMemberWhere(input);

  const skip = (page - 1) * pageSize;
  const [fetched, total] = await Promise.all([
    prisma.waitlistEntry.findMany({
      skip,
      take: pageSize + 1,
      where,
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      include: { cardAddress: { select: { id: true } } },
    }),
    prisma.waitlistEntry.count({ where }),
  ]);

  return {
    entries: fetched.slice(0, pageSize).map(({ cardAddress, ...entry }) => ({
      ...entry,
      hasCardAddress: Boolean(cardAddress),
    })),
    hasNext: fetched.length > pageSize,
    firstSerial: total - skip,
    total,
  };
}

export async function getWaitlistStats(): Promise<WaitlistStats> {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [total, unsubscribed, joinedLast7Days] = await Promise.all([
    prisma.waitlistEntry.count({ where: { status: "APPROVED" } }),
    prisma.waitlistEntry.count({
      where: { status: "APPROVED", unsubscribedAt: { not: null } },
    }),
    prisma.waitlistEntry.count({
      where: { status: "APPROVED", submittedAt: { gte: weekAgo } },
    }),
  ]);
  return {
    total,
    active: total - unsubscribed,
    unsubscribed,
    joinedLast7Days,
  };
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Typed by the public: a leading = + - @ would run as a spreadsheet formula. */
function csvText(value: string): string {
  return csvEscape(/^[=+\-@]/.test(value) ? `'${value}` : value);
}

/**
 * Full unpaginated export for the admin CSV download, fine at waitlist
 * scale (thousands, not millions, of rows before December). Revisit if this
 * ever needs to stream rather than build the whole string in memory.
 */
export async function exportWaitlistEntriesToCsv(
  filters: WaitlistMemberFilters = {},
): Promise<string> {
  const entries = await prisma.waitlistEntry.findMany({
    where: waitlistMemberWhere(filters),
    orderBy: { submittedAt: "desc" },
  });

  const header = [
    "Full name",
    "Email",
    "Phone",
    "Insider code",
    "Fitness level",
    "Source",
    "Country",
    "Region",
    "City",
    "Came from",
    "Link source",
    "Link medium",
    "Campaign",
    "Link content",
    "Submitted at (India time)",
    "Status",
    "Fitness activity",
    "Why they want to join",
    "Session they picked",
    "Gear they wish existed",
    "Approved at (India time)",
  ];
  const rows = entries.map((entry) => [
    csvText(entry.fullName),
    csvEscape(entry.email),
    csvEscape(entry.phone),
    entry.insiderCode ?? "",
    entry.movementFlex?.toString() ?? "",
    csvEscape(entry.source ?? ""),
    csvEscape(entry.country ?? ""),
    csvEscape(entry.region ?? ""),
    csvEscape(entry.city ?? ""),
    csvEscape(entry.referrerHost ?? ""),
    csvEscape(entry.utmSource ?? ""),
    csvEscape(entry.utmMedium ?? ""),
    csvEscape(entry.utmCampaign ?? ""),
    csvEscape(entry.utmContent ?? ""),
    istSheetDateTime(entry.submittedAt),
    entry.unsubscribedAt ? "Unsubscribed" : "Active",
    csvText(entry.activity ?? ""),
    csvText(entry.joinReasons.join("; ")),
    csvText(entry.sessionPick ?? ""),
    csvText(entry.gearWish ?? ""),
    entry.reviewedAt ? istSheetDateTime(entry.reviewedAt) : "",
  ]);

  return [header, ...rows].map((row) => row.join(",")).join("\n");
}
