import { prisma, type Prisma } from "@onwei/database";
import { sendMetaRequest, type MetaSendResult } from "./metaConversions";

// The record of what our server sent Meta (admin, Meta tracking), the resend
// job for sends that failed because Meta was down or busy, and the staff
// settings (test code, domain verification). 2026-12-16.

/** Waits between tries: 10 minutes, then 1, 3, 12 and 24 hours. */
const RETRY_AFTER_MIN = [10, 60, 180, 720, 1440];
/** Meta takes events up to 7 days old; stop a little before that. */
const GIVE_UP_AFTER_MS = 6.5 * 24 * 60 * 60 * 1000;
/** How long log rows are kept. */
export const META_LOG_KEEP_DAYS = 30;

export interface MetaEventStore {
  /** True when this event already reached Meta (don't send it twice). */
  alreadySent(eventName: string, eventId: string): Promise<boolean>;
  record(input: {
    eventName: string;
    eventId: string;
    payload: Record<string, unknown>;
    result: MetaSendResult;
    test: boolean;
  }): Promise<void>;
}

function nextTry(attempts: number, now: Date): Date | null {
  const minutes = RETRY_AFTER_MIN[attempts - 1];
  return minutes === undefined
    ? null
    : new Date(now.getTime() + minutes * 60_000);
}

/** The database store. Every call is best effort: a log problem never stops a send. */
export const prismaMetaStore: MetaEventStore = {
  async alreadySent(eventName, eventId) {
    try {
      const row = await prisma.metaEventLog.findUnique({
        where: { eventName_eventId: { eventName, eventId } },
        select: { status: true },
      });
      return row?.status === "SENT";
    } catch {
      return false;
    }
  },
  async record({ eventName, eventId, payload, result, test }) {
    if (result.notSetUp) return;
    const now = new Date();
    const status = result.ok
      ? "SENT"
      : result.retryable
        ? "RETRYING"
        : "FAILED";
    const data = {
      status,
      payload: payload as Prisma.InputJsonValue,
      error: result.ok
        ? null
        : (result.error ?? `HTTP ${result.status ?? "?"}`),
      sentAt: result.ok ? now : null,
      nextAttemptAt: status === "RETRYING" ? nextTry(1, now) : null,
      test,
    } as const;
    try {
      await prisma.metaEventLog.upsert({
        where: { eventName_eventId: { eventName, eventId } },
        create: { eventName, eventId, ...data },
        update: { ...data, attempts: { increment: 1 } },
      });
    } catch (error) {
      console.error("[meta] log write failed", error);
    }
  },
};

// ------------------------------------------------------------ settings

export interface MetaSettings {
  testEventCode: string | null;
  domainVerification: string | null;
  updatedAt: Date | null;
}

let cached: { at: number; value: MetaSettings } | null = null;
const CACHE_MS = 30_000;

/** The staff settings, cached 30s in this process. Never throws. */
export async function getMetaSettings(): Promise<MetaSettings> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  try {
    const row = await prisma.metaSetting.findUnique({
      where: { id: "singleton" },
    });
    const value = {
      testEventCode: row?.testEventCode ?? null,
      domainVerification: row?.domainVerification ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
    cached = { at: Date.now(), value };
    return value;
  } catch {
    return (
      cached?.value ?? {
        testEventCode: null,
        domainVerification: null,
        updatedAt: null,
      }
    );
  }
}

/** Meta's test codes look like TEST12345. */
export const META_TEST_CODE = /^TEST[A-Z0-9]{2,20}$/;
/** Meta's domain verification code: letters and digits. */
export const META_DOMAIN_CODE = /^[a-z0-9]{10,64}$/;

/** Saves the settings (admin). Values are checked by the caller's schema. */
export async function saveMetaSettings(
  input: { testEventCode: string | null; domainVerification: string | null },
  staffUserId: string,
): Promise<void> {
  await prisma.$transaction([
    prisma.metaSetting.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", ...input, updatedByStaffId: staffUserId },
      update: { ...input, updatedByStaffId: staffUserId },
    }),
    prisma.auditLog.create({
      data: {
        actorType: "STAFF",
        staffUserId,
        action: "meta_settings.update",
        entityType: "MetaSetting",
        entityId: "singleton",
        afterState: {
          testCodeSet: Boolean(input.testEventCode),
          domainVerification: input.domainVerification,
        },
      },
    }),
  ]);
  cached = null;
}

// ------------------------------------------------------------ resends

/**
 * Tries again every send that failed because Meta was down or busy, when its
 * wait is over (hourly job). Gives up after five tries or six and a half days
 * (Meta refuses older events). Also deletes log rows older than 30 days.
 */
export async function resendMetaEvents(
  now: Date = new Date(),
  deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<{ sent: number; failed: number; waiting: number; deleted: number }> {
  const due = await prisma.metaEventLog.findMany({
    where: { status: "RETRYING", nextAttemptAt: { lte: now } },
    orderBy: { nextAttemptAt: "asc" },
    take: 200,
  });
  let sent = 0;
  let failed = 0;
  let waiting = 0;
  for (const row of due) {
    const tooOld = now.getTime() - row.createdAt.getTime() > GIVE_UP_AFTER_MS;
    const result: MetaSendResult = tooOld
      ? { ok: false, error: "Too old for Meta (over 6 days)", retryable: false }
      : await sendMetaRequest(row.payload as Record<string, unknown>, deps);
    if (result.notSetUp) break;
    const attempts = row.attempts + 1;
    const later = result.retryable ? nextTry(attempts, now) : null;
    const status = result.ok ? "SENT" : later ? "RETRYING" : "FAILED";
    if (status === "SENT") sent += 1;
    else if (status === "FAILED") failed += 1;
    else waiting += 1;
    await prisma.metaEventLog.update({
      where: { id: row.id },
      data: {
        status,
        attempts,
        sentAt: result.ok ? now : null,
        nextAttemptAt: status === "RETRYING" ? later : null,
        error: result.ok
          ? null
          : (result.error ?? `HTTP ${result.status ?? "?"}`),
      },
    });
  }
  const { count: deleted } = await prisma.metaEventLog.deleteMany({
    where: {
      createdAt: {
        lt: new Date(now.getTime() - META_LOG_KEEP_DAYS * 86_400_000),
      },
    },
  });
  return { sent, failed, waiting, deleted };
}

// ------------------------------------------------------------ admin report

export interface MetaEventCounts {
  eventName: string;
  sent: number;
  retrying: number;
  failed: number;
}

export interface MetaTrackingReport {
  today: MetaEventCounts[];
  week: MetaEventCounts[];
  /** Staff test sends in the last 7 days (not counted above). */
  testSends: number;
  /** Share of last-7-day sends that carried an email or phone (0 to 1). */
  matchShare: number | null;
  /** Latest sends that failed or are waiting for another try. */
  problems: {
    eventName: string;
    status: "RETRYING" | "FAILED";
    error: string | null;
    attempts: number;
    createdAt: Date;
    nextAttemptAt: Date | null;
  }[];
  lastSentAt: Date | null;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function istMidnight(now: Date): Date {
  const local = new Date(now.getTime() + IST_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - IST_OFFSET_MS);
}

async function countsSince(since: Date): Promise<MetaEventCounts[]> {
  const groups = await prisma.metaEventLog.groupBy({
    by: ["eventName", "status"],
    where: { createdAt: { gte: since }, test: false },
    _count: { _all: true },
  });
  const byEvent = new Map<string, MetaEventCounts>();
  for (const g of groups) {
    const row = byEvent.get(g.eventName) ?? {
      eventName: g.eventName,
      sent: 0,
      retrying: 0,
      failed: 0,
    };
    if (g.status === "SENT") row.sent += g._count._all;
    else if (g.status === "RETRYING") row.retrying += g._count._all;
    else row.failed += g._count._all;
    byEvent.set(g.eventName, row);
  }
  return [...byEvent.values()];
}

/** What the admin Meta tracking page shows. */
export async function getMetaTrackingReport(
  now: Date = new Date(),
): Promise<MetaTrackingReport> {
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const [today, week, testSends, recent, problems, last] = await Promise.all([
    countsSince(istMidnight(now)),
    countsSince(weekAgo),
    prisma.metaEventLog.count({
      where: { createdAt: { gte: weekAgo }, test: true },
    }),
    prisma.metaEventLog.findMany({
      where: { createdAt: { gte: weekAgo }, test: false },
      select: { payload: true },
      orderBy: { createdAt: "desc" },
      take: 2000,
    }),
    prisma.metaEventLog.findMany({
      where: { status: { in: ["RETRYING", "FAILED"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        eventName: true,
        status: true,
        error: true,
        attempts: true,
        createdAt: true,
        nextAttemptAt: true,
      },
    }),
    prisma.metaEventLog.findFirst({
      where: { status: "SENT" },
      orderBy: { sentAt: "desc" },
      select: { sentAt: true },
    }),
  ]);
  const matched = recent.filter((row) => {
    const event = (row.payload as { data?: { user_data?: object }[] })
      ?.data?.[0];
    const user = (event?.user_data ?? {}) as Record<string, unknown>;
    return Boolean(user.em || user.ph);
  }).length;
  return {
    today,
    week,
    testSends,
    matchShare: recent.length ? matched / recent.length : null,
    problems: problems.map((p) => ({
      ...p,
      status: p.status as "RETRYING" | "FAILED",
    })),
    lastSentAt: last?.sentAt ?? null,
  };
}
