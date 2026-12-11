import {
  UNDELIVERABLE_FAILURE_CODES,
  failureKindOf,
  groupFailures,
  type FailureGroup,
} from "./failures";
import { prisma, type Prisma, type WhatsAppStatus } from "@onwei/database";
import { writeAuditLog } from "../../admin/auditLog";
import type { AuditActor } from "../../admin/types";
import {
  createInsiderLinkToken,
  insiderAddressUrl,
} from "../../insiders/insiderLink";
import { readGupshupConfig, type GupshupConfig } from "./gupshupClient";
import type { GupshupTemplateSummary } from "./gupshupTemplates";
import {
  CAMPAIGN_FILL_KINDS,
  CAMPAIGN_MAX_RECIPIENTS,
  CAMPAIGN_BATCH_SIZE,
  cleanFillText,
  sampleCampaignParams,
  selectionLabel,
  type CampaignFillKind,
  type CampaignFillSlot,
  type ContactSelection,
} from "./campaignFill";
import {
  type ContactOrder,
  loadContacts,
  resolveSelection,
  sendAllowed,
  type WhatsAppContact,
} from "./contacts";

import { firstNameOf } from "./purposes";
import { deliverTemplate } from "./send";

export * from "./campaignFill";

/**
 * Staff sends from admin WhatsApp: any approved Gupshup template, each blank
 * filled from the person (name, Insider code, address link) or with fixed
 * text, to Insiders and customers (contacts.ts). The page sends in small
 * batches so staff see progress and can stop. People who replied STOP, and
 * anyone who hasn't agreed to that kind of message, are always skipped.
 */

export interface CampaignMember {
  /** The Insider's id, for address links. Null for customers. */
  id: string | null;
  fullName: string;
  insiderCode: string | null;
  /** Their latest paid order, for order values. */
  order?: ContactOrder | null;
}

export function contactAsMember(contact: WhatsAppContact): CampaignMember {
  return {
    id: contact.insider?.id ?? null,
    fullName: contact.name,
    insiderCode: contact.insider?.code ?? null,
    order: contact.customer?.latestOrder ?? null,
  };
}

export interface FillContext {
  siteUrl: string;
  secret: string | undefined;
}

/**
 * The params for one member, in Gupshup order. Null when a value is missing
 * (no Insider code yet, or the link secret isn't set).
 */
export function campaignParams(
  fill: CampaignFillSlot[],
  member: CampaignMember,
  context: FillContext,
): string[] | null {
  const params: string[] = [];
  for (const slot of fill) {
    let value: string | null = null;
    try {
      switch (slot.kind) {
        case "firstName":
          value = firstNameOf(member.fullName);
          break;
        case "fullName":
          value = cleanFillText(member.fullName) || null;
          break;
        case "insiderCode":
          value = member.insiderCode;
          break;
        case "addressLink":
          value = member.id
            ? insiderAddressUrl(member.id, context.siteUrl, context.secret)
            : null;
          break;
        case "addressToken":
          value = member.id
            ? createInsiderLinkToken("address", member.id, context.secret)
            : null;
          break;
        case "orderNumber":
          value = member.order?.number ?? null;
          break;
        case "orderStatus":
          value = member.order?.status ?? null;
          break;
        case "orderItems":
          value = cleanFillText(member.order?.items ?? "") || null;
          break;
        case "orderTotal":
          value = member.order?.total ?? null;
          break;
        case "orderLink":
          value = member.order
            ? `${context.siteUrl.replace(/\/$/, "")}/account/orders/${member.order.number}`
            : null;
          break;
        case "text":
          value = cleanFillText(slot.text ?? "") || null;
          break;
      }
    } catch {
      value = null;
    }
    if (!value) return null;
    params.push(value);
  }
  return params;
}

// ---------- Who it goes to ----------

export interface CampaignPlan {
  /** People in the selection before anyone is left out. */
  matched: number;
  optedOut: number;
  /** Haven't agreed to this kind of message (see contacts.ts). */
  noPermission: number;
  /** A blank needs something they don't have (an Insider code, a name). */
  missingValue: number;
  /** Already got this template (sent, delivered or read). */
  alreadyGot: number;
  /** Failed as "not on WhatsApp" lately, so left out. */
  undeliverable: number;
  /** Already got it, but still included because repeats are allowed. */
  repeats: number;
  /** Who will get it: phone numbers. */
  keys: string[];
  /** More matched than one send can take. */
  overLimit: boolean;
}

const UNDELIVERABLE_DAYS = 90;

/**
 * Numbers that failed as "not on WhatsApp" in the last 90 days and haven't
 * received anything since. Insiders sends leave them out, so they don't fail
 * again and drag the numbers down.
 */
export async function undeliverablePhones(
  phones: string[],
  now: Date = new Date(),
): Promise<Set<string>> {
  if (phones.length === 0) return new Set();
  const since = new Date(now.getTime() - UNDELIVERABLE_DAYS * 86_400_000);
  const failed = await prisma.whatsAppMessage.groupBy({
    by: ["phone"],
    where: {
      phone: { in: phones },
      status: "FAILED",
      failureCode: { in: UNDELIVERABLE_FAILURE_CODES },
      createdAt: { gte: since },
    },
    _max: { createdAt: true },
  });
  if (failed.length === 0) return new Set();
  const reached = await prisma.whatsAppMessage.groupBy({
    by: ["phone"],
    where: {
      phone: { in: failed.map((f) => f.phone) },
      status: { in: ["DELIVERED", "READ"] },
    },
    _max: { createdAt: true },
  });
  const lastReached = new Map(reached.map((r) => [r.phone, r._max.createdAt]));
  return new Set(
    failed
      .filter((f) => {
        const ok = lastReached.get(f.phone);
        return !ok || (f._max.createdAt !== null && ok < f._max.createdAt);
      })
      .map((f) => f.phone),
  );
}

/** Counts who will get it and why others won't. No names or numbers. */
export async function planCampaign(input: {
  selection: ContactSelection;
  templateName: string;
  category: string;
  fill: CampaignFillSlot[];
  context: FillContext;
  allowRepeat: boolean;
}): Promise<CampaignPlan> {
  const everyone = await resolveSelection(input.selection);
  const overLimit = everyone.length > CAMPAIGN_MAX_RECIPIENTS;
  const list = everyone.slice(0, CAMPAIGN_MAX_RECIPIENTS);
  const phones = list.map((c) => c.key);

  const [optOuts, earlier, cantGet] = await Promise.all([
    prisma.whatsAppOptOut.findMany({
      where: { phone: { in: phones } },
      select: { phone: true },
    }),
    prisma.whatsAppMessage.findMany({
      where: {
        templateName: input.templateName,
        status: { not: "FAILED" },
        phone: { in: phones },
      },
      distinct: ["phone"],
      select: { phone: true },
    }),
    undeliverablePhones(phones),
  ]);
  const stopped = new Set(optOuts.map((o) => o.phone));
  const got = new Set(earlier.map((m) => m.phone));

  const plan: CampaignPlan = {
    matched: list.length,
    optedOut: 0,
    noPermission: 0,
    missingValue: 0,
    alreadyGot: 0,
    undeliverable: 0,
    repeats: 0,
    keys: [],
    overLimit,
  };
  for (const contact of list) {
    if (stopped.has(contact.key)) plan.optedOut++;
    else if (!sendAllowed(contact, input.category)) plan.noPermission++;
    else if (cantGet.has(contact.key)) plan.undeliverable++;
    else if (
      !campaignParams(input.fill, contactAsMember(contact), input.context)
    )
      plan.missingValue++;
    else if (got.has(contact.key) && !input.allowRepeat) plan.alreadyGot++;
    else {
      if (got.has(contact.key)) plan.repeats++;
      plan.keys.push(contact.key);
    }
  }
  return plan;
}

// ---------- Sending ----------

export interface CreateCampaignInput {
  template: Pick<
    GupshupTemplateSummary,
    "id" | "name" | "category" | "language" | "bodyText"
  >;
  fill: CampaignFillSlot[];
  headerImageUrl: string | null;
  selection: ContactSelection;
  plannedCount: number;
}

export async function createCampaign(
  input: CreateCampaignInput,
  actor: AuditActor,
): Promise<{ id: string }> {
  const fill = input.fill.map((slot) =>
    slot.kind === "text"
      ? { kind: slot.kind, text: cleanFillText(slot.text ?? "") }
      : { kind: slot.kind },
  );
  return prisma.$transaction(async (tx) => {
    const campaign = await tx.whatsAppCampaign.create({
      data: {
        gupshupTemplateId: input.template.id,
        templateName: input.template.name,
        category: input.template.category,
        language: input.template.language,
        bodyText: input.template.bodyText,
        fill,
        headerImageUrl: input.headerImageUrl,
        audienceLabel: selectionLabel(input.selection),
        plannedCount: input.plannedCount,
        createdById: actor.staffUserId,
      },
      select: { id: true },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "insider.whatsapp.campaign",
        entityType: "WhatsAppCampaign",
        entityId: campaign.id,
        afterState: {
          templateName: input.template.name,
          audience: selectionLabel(input.selection),
          plannedCount: input.plannedCount,
        },
      },
      tx,
    );
    return campaign;
  });
}

function readFill(raw: Prisma.JsonValue): CampaignFillSlot[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const kind = (item as Record<string, unknown>).kind;
    const text = (item as Record<string, unknown>).text;
    if (!CAMPAIGN_FILL_KINDS.includes(kind as CampaignFillKind)) return [];
    return [
      {
        kind: kind as CampaignFillKind,
        ...(typeof text === "string" ? { text } : {}),
      },
    ];
  });
}

export interface CampaignBatchResult {
  sent: number;
  failed: number;
  skipped: number;
}

/**
 * Sends one batch of a campaign to these phone numbers. Every person is
 * checked again here (STOP, permission for this kind of message, missing
 * values), so a stale page can't reach the wrong people. Never throws for
 * one person's failure.
 */
export async function sendCampaignBatch(
  campaignId: string,
  keys: string[],
  context: FillContext,
  options: {
    config?: GupshupConfig | null;
    fetchImpl?: typeof fetch;
    pauseMs?: number;
  } = {},
): Promise<CampaignBatchResult | { error: "NOT_FOUND" | "NOT_CONFIGURED" }> {
  const config =
    options.config === undefined ? readGupshupConfig() : options.config;
  if (!config) return { error: "NOT_CONFIGURED" };
  const campaign = await prisma.whatsAppCampaign.findUnique({
    where: { id: campaignId },
  });
  if (!campaign) return { error: "NOT_FOUND" };
  const fill = readFill(campaign.fill);

  const unique = [...new Set(keys)].slice(0, CAMPAIGN_BATCH_SIZE);
  const contacts = await loadContacts(unique);
  const phones = contacts.map((c) => c.key);
  const [optOuts, cantGet] = await Promise.all([
    prisma.whatsAppOptOut.findMany({
      where: { phone: { in: phones } },
      select: { phone: true },
    }),
    undeliverablePhones(phones),
  ]);
  const stopped = new Set([...optOuts.map((o) => o.phone), ...cantGet]);

  const result: CampaignBatchResult = {
    sent: 0,
    failed: 0,
    skipped: unique.length - contacts.length,
  };
  for (const contact of contacts) {
    const params =
      stopped.has(contact.key) || !sendAllowed(contact, campaign.category)
        ? null
        : campaignParams(fill, contactAsMember(contact), context);
    if (!params) {
      result.skipped++;
      continue;
    }
    try {
      const sent = await deliverTemplate(
        {
          purpose: "CAMPAIGN",
          phone: contact.key,
          templateId: campaign.gupshupTemplateId,
          templateName: campaign.templateName,
          params,
          imageUrl: campaign.headerImageUrl,
          waitlistEntryId: contact.insider?.id,
          customerId: contact.customer?.id,
          campaignId: campaign.id,
        },
        config,
        options.fetchImpl,
      );
      result[sent.status]++;
    } catch (error) {
      console.error("[whatsapp] campaign send error", campaign.id, error);
      result.failed++;
    }
    if (options.pauseMs) {
      await new Promise((resolve) => setTimeout(resolve, options.pauseMs));
    }
  }
  return result;
}

/** One test message with sample values, logged without a campaign. */
export async function sendCampaignTest(
  input: {
    template: Pick<GupshupTemplateSummary, "id" | "name">;
    fill: CampaignFillSlot[];
    headerImageUrl: string | null;
    phone: string;
  },
  options: { config?: GupshupConfig | null; fetchImpl?: typeof fetch } = {},
) {
  const config =
    options.config === undefined ? readGupshupConfig() : options.config;
  if (!config) return { status: "skipped" as const };
  return deliverTemplate(
    {
      purpose: "CAMPAIGN",
      phone: input.phone,
      templateId: input.template.id,
      templateName: input.template.name,
      params: sampleCampaignParams(input.fill),
      imageUrl: input.headerImageUrl,
    },
    config,
    options.fetchImpl,
  );
}

// ---------- Log ----------

/**
 * FAILED here leaves out messages Meta held back (marketing limits,
 * experiments): those are counted in `held`, since they aren't our problem.
 */
export type CampaignCounts = Record<WhatsAppStatus, number> & {
  total: number;
  held: number;
};

function emptyCounts(): CampaignCounts {
  return {
    SENDING: 0,
    SENT: 0,
    DELIVERED: 0,
    READ: 0,
    FAILED: 0,
    total: 0,
    held: 0,
  };
}

/** Adds one grouped row, moving Meta's holds out of FAILED. */
export function addToCounts(
  counts: CampaignCounts,
  status: WhatsAppStatus,
  failureCode: string | null,
  n: number,
): void {
  counts.total += n;
  if (status === "FAILED" && failureKindOf(failureCode) === "HELD") {
    counts.held += n;
  } else {
    counts[status] += n;
  }
}

export interface CampaignListRow {
  id: string;
  templateName: string;
  category: string;
  audienceLabel: string;
  plannedCount: number;
  createdAt: Date;
  sentBy: string | null;
  counts: CampaignCounts;
}

export async function listCampaigns(input: {
  page: number;
  pageSize: number;
}): Promise<{ rows: CampaignListRow[]; hasNext: boolean }> {
  const rows = await prisma.whatsAppCampaign.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (Math.max(input.page, 1) - 1) * input.pageSize,
    take: input.pageSize + 1,
  });
  const page = rows.slice(0, input.pageSize);
  const ids = page.map((r) => r.id);
  const staffIds = [
    ...new Set(page.map((r) => r.createdById).filter(Boolean)),
  ] as string[];
  const [grouped, staff] = await Promise.all([
    ids.length
      ? prisma.whatsAppMessage.groupBy({
          by: ["campaignId", "status", "failureCode"],
          where: { campaignId: { in: ids } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    staffIds.length
      ? prisma.staffUser.findMany({
          where: { id: { in: staffIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);
  const names = new Map(staff.map((s) => [s.id, s.name]));
  return {
    rows: page.map((row) => {
      const counts = emptyCounts();
      for (const g of grouped) {
        if (g.campaignId !== row.id) continue;
        addToCounts(counts, g.status, g.failureCode, g._count._all);
      }
      return {
        id: row.id,
        templateName: row.templateName,
        category: row.category,
        audienceLabel: row.audienceLabel,
        plannedCount: row.plannedCount,
        createdAt: row.createdAt,
        sentBy: row.createdById ? (names.get(row.createdById) ?? null) : null,
        counts,
      };
    }),
    hasNext: rows.length > input.pageSize,
  };
}

export interface CampaignDetail extends CampaignListRow {
  bodyText: string;
  fill: CampaignFillSlot[];
  headerImageUrl: string | null;
}

export async function getCampaign(id: string): Promise<CampaignDetail | null> {
  const row = await prisma.whatsAppCampaign.findUnique({ where: { id } });
  if (!row) return null;
  const [grouped, staff] = await Promise.all([
    prisma.whatsAppMessage.groupBy({
      by: ["status", "failureCode"],
      where: { campaignId: id },
      _count: { _all: true },
    }),
    row.createdById
      ? prisma.staffUser.findUnique({
          where: { id: row.createdById },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);
  const counts = emptyCounts();
  for (const g of grouped) {
    addToCounts(counts, g.status, g.failureCode, g._count._all);
  }
  return {
    id: row.id,
    templateName: row.templateName,
    category: row.category,
    audienceLabel: row.audienceLabel,
    plannedCount: row.plannedCount,
    createdAt: row.createdAt,
    sentBy: staff?.name ?? null,
    counts,
    bodyText: row.bodyText,
    fill: readFill(row.fill),
    headerImageUrl: row.headerImageUrl,
  };
}

/** WhatsApps that belong to Insiders: sends from admin plus the automatic ones. */
export const INSIDER_WHATSAPP_PURPOSES = [
  "CAMPAIGN",
  "WAITLIST_JOINED",
  "INSIDER_CODE",
] as const;
export type InsiderWhatsAppPurpose = (typeof INSIDER_WHATSAPP_PURPOSES)[number];

export interface InsiderWhatsAppStats {
  all: CampaignCounts;
  byPurpose: Record<InsiderWhatsAppPurpose, CampaignCounts>;
  /** Real failures only (not Meta's holds), most common first. */
  topFailures: FailureGroup[];
}

/**
 * Totals for Insider WhatsApps sent since `since`, or in the last `days` days.
 * All time when neither is given.
 */
export async function getInsiderWhatsAppStats(
  input: { since?: Date; days?: number } = {},
): Promise<InsiderWhatsAppStats> {
  const since =
    input.since ??
    (input.days ? new Date(Date.now() - input.days * 86_400_000) : undefined);
  const where: Prisma.WhatsAppMessageWhereInput = {
    purpose: { in: [...INSIDER_WHATSAPP_PURPOSES] },
    ...(since ? { createdAt: { gte: since } } : {}),
  };
  const [grouped, failures] = await Promise.all([
    prisma.whatsAppMessage.groupBy({
      by: ["purpose", "status", "failureCode"],
      where,
      _count: { _all: true },
    }),
    prisma.whatsAppMessage.groupBy({
      by: ["failureCode", "failureReason"],
      where: { ...where, status: "FAILED" },
      _count: { _all: true },
    }),
  ]);
  const all = emptyCounts();
  const byPurpose = {
    CAMPAIGN: emptyCounts(),
    WAITLIST_JOINED: emptyCounts(),
    INSIDER_CODE: emptyCounts(),
  };
  for (const g of grouped) {
    const n = g._count._all;
    addToCounts(all, g.status, g.failureCode, n);
    addToCounts(
      byPurpose[g.purpose as InsiderWhatsAppPurpose],
      g.status,
      g.failureCode,
      n,
    );
  }
  return {
    all,
    byPurpose,
    topFailures: groupFailures(failures).slice(0, 3),
  };
}
