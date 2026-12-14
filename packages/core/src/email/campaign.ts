import { Prisma, prisma } from "@onwei/database";
import {
  createCampaignSender,
  mergeFieldsIn,
  renderCampaignEmail,
  type BatchEmailSender,
  type EmailSender,
  type RenderedEmail,
} from "@onwei/emails";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import {
  createInsiderLinkToken,
  verifyInsiderLinkToken,
} from "../insiders/insiderLink";
import { firstNameOf } from "../messaging/whatsapp/purposes";
import {
  EMAIL_MAX_RECIPIENTS,
  EMAIL_SAMPLE_VALUES,
  EMAIL_SEND_BATCH,
  emailSelectionLabel,
  type EmailKind,
  type EmailPlanCounts,
  type EmailSelection,
} from "./campaignShared";
import {
  emailAllowed,
  loadEmailContacts,
  normalizeEmail,
  resolveEmailSelection,
  type EmailContact,
} from "./contacts";

/**
 * Admin Email (owner, 2026-12-14): staff upload a finished HTML email and
 * send it to Insiders, customers and subscribers. The page sends in batches
 * of 50 (one Resend request each) so staff see progress and can stop. A
 * delivery row per address is claimed first, so nobody gets the same email
 * twice, and every person is checked again at send time.
 */

export interface EmailSendContext {
  siteUrl: string;
  /** INSIDER_LINK_SECRET, signs the unsubscribe links. */
  secret: string | undefined;
  sender?: EmailSender & BatchEmailSender;
}

// ---------- Unsubscribe links ----------

function encodeKey(email: string): string {
  return Buffer.from(normalizeEmail(email), "utf8").toString("base64url");
}

/** The reader's own unsubscribe links. Throws without INSIDER_LINK_SECRET. */
export function emailUnsubscribeLinks(
  email: string,
  siteUrl: string,
  secret: string | undefined,
): { unsubscribeUrl: string; oneClickUnsubscribeUrl: string } {
  const base = siteUrl.replace(/\/$/, "");
  const token = encodeURIComponent(
    createInsiderLinkToken("email", encodeKey(email), secret),
  );
  return {
    unsubscribeUrl: `${base}/email/unsubscribe?t=${token}`,
    oneClickUnsubscribeUrl: `${base}/api/email/unsubscribe?t=${token}`,
  };
}

/**
 * One-click or page unsubscribe from an admin Email link. Stops offers to
 * that address everywhere: the Email list, Insider emails and the
 * newsletter. Order and membership emails still go.
 */
export async function unsubscribeEmailAddress(
  token: string,
  secret: string | undefined,
): Promise<"DONE" | "INVALID"> {
  const result = verifyInsiderLinkToken("email", token, secret);
  if (!result.ok) return "INVALID";
  let email: string;
  try {
    email = normalizeEmail(
      Buffer.from(result.entryId, "base64url").toString("utf8"),
    );
  } catch {
    return "INVALID";
  }
  if (!email.includes("@")) return "INVALID";
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.emailSuppression.findUnique({
      where: { email },
    });
    if (!existing) {
      await tx.emailSuppression.create({ data: { email, source: "link" } });
    }
    const match = { email: { equals: email, mode: "insensitive" as const } };
    await tx.waitlistEntry.updateMany({
      where: { ...match, unsubscribedAt: null },
      data: { unsubscribedAt: now },
    });
    await tx.newsletterSubscriber.updateMany({
      where: { ...match, unsubscribedAt: null },
      data: { unsubscribedAt: now },
    });
  });
  return "DONE";
}

// ---------- Who it goes to ----------

/** Each person's values, or null when the email needs one they don't have. */
export function emailValuesFor(
  contact: EmailContact,
  fields: string[],
): Record<string, string> | null {
  const values: Record<string, string> = {
    first_name: firstNameOf(contact.name),
    full_name: contact.name.trim() || "there",
  };
  if (fields.includes("insider_code")) {
    if (!contact.insider?.code) return null;
    values.insider_code = contact.insider.code;
  }
  return values;
}

export interface EmailPlan extends EmailPlanCounts {
  /** Who will get it: lowercased addresses. */
  keys: string[];
}

/** Counts who will get it and why others won't. */
export async function planEmailCampaign(input: {
  selection: EmailSelection;
  kind: EmailKind;
  /** The email (and subject), to see which blanks it needs. */
  html: string;
  subject: string;
}): Promise<EmailPlan> {
  const everyone = await resolveEmailSelection(input.selection);
  const fields = [
    ...mergeFieldsIn(input.html),
    ...mergeFieldsIn(input.subject),
  ];
  const plan: EmailPlan = {
    matched: Math.min(everyone.length, EMAIL_MAX_RECIPIENTS),
    unsubscribed: 0,
    noPermission: 0,
    missingValue: 0,
    willGet: 0,
    overLimit: everyone.length > EMAIL_MAX_RECIPIENTS,
    keys: [],
  };
  for (const contact of everyone.slice(0, EMAIL_MAX_RECIPIENTS)) {
    const unsubscribed =
      contact.suppressed ||
      Boolean(contact.insider?.unsubscribed) ||
      Boolean(contact.subscriber?.unsubscribed);
    if (input.kind === "MARKETING" && unsubscribed) plan.unsubscribed++;
    else if (!emailAllowed(contact, input.kind)) plan.noPermission++;
    else if (!emailValuesFor(contact, fields)) plan.missingValue++;
    else plan.keys.push(contact.key);
  }
  plan.willGet = plan.keys.length;
  return plan;
}

// ---------- Sending ----------

export async function createEmailCampaign(
  input: {
    subject: string;
    preheader: string;
    html: string;
    kind: EmailKind;
    selection: EmailSelection;
    plannedCount: number;
  },
  actor: AuditActor,
): Promise<{ id: string }> {
  const audienceLabel = emailSelectionLabel(input.selection);
  return prisma.$transaction(async (tx) => {
    const campaign = await tx.emailCampaign.create({
      data: {
        subject: input.subject,
        preheader: input.preheader,
        html: input.html,
        kind: input.kind,
        audienceLabel,
        plannedCount: input.plannedCount,
        createdById: actor.staffUserId,
      },
      select: { id: true },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "email.campaign.send",
        entityType: "EmailCampaign",
        entityId: campaign.id,
        afterState: {
          subject: input.subject,
          kind: input.kind,
          audience: audienceLabel,
          plannedCount: input.plannedCount,
        },
      },
      tx,
    );
    return campaign;
  });
}

function renderFor(
  campaign: { subject: string; preheader: string; html: string; kind: string },
  email: string,
  values: Record<string, string>,
  ctx: EmailSendContext,
): RenderedEmail {
  return renderCampaignEmail({
    subject: campaign.subject,
    preheader: campaign.preheader,
    html: campaign.html,
    values,
    marketing: campaign.kind === "MARKETING",
    ...emailUnsubscribeLinks(email, ctx.siteUrl, ctx.secret),
  });
}

export interface EmailBatchResult {
  sent: number;
  failed: number;
  skipped: number;
}

/**
 * Sends one batch (up to 50 addresses) in one Resend request. Each person
 * is checked again (unsubscribed, permission, missing values) and claimed
 * with a delivery row first; anyone already claimed is skipped. Never
 * throws for a failed send: the rows are marked failed instead.
 */
export async function sendEmailCampaignBatch(
  campaignId: string,
  keys: string[],
  ctx: EmailSendContext,
): Promise<EmailBatchResult | { error: "NOT_FOUND" }> {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
  });
  if (!campaign) return { error: "NOT_FOUND" };
  // Checked before anything is claimed: links can't be made without it.
  emailUnsubscribeLinks("check@onwei.in", ctx.siteUrl, ctx.secret);

  const unique = [...new Set(keys.map(normalizeEmail))].slice(
    0,
    EMAIL_SEND_BATCH,
  );
  const contacts = await loadEmailContacts(unique);
  const fields = [
    ...mergeFieldsIn(campaign.html),
    ...mergeFieldsIn(campaign.subject),
  ];
  const result: EmailBatchResult = {
    sent: 0,
    failed: 0,
    skipped: unique.length - contacts.length,
  };

  const ready: { deliveryId: string; to: string; email: RenderedEmail }[] = [];
  for (const contact of contacts) {
    const values = emailAllowed(contact, campaign.kind)
      ? emailValuesFor(contact, fields)
      : null;
    if (!values) {
      result.skipped++;
      continue;
    }
    let deliveryId: string;
    try {
      deliveryId = (
        await prisma.emailDelivery.create({
          data: {
            campaignId,
            email: contact.key,
            waitlistEntryId: contact.insider?.id ?? null,
            customerId: contact.customer?.id ?? null,
          },
          select: { id: true },
        })
      ).id;
    } catch (error) {
      // Already claimed by this or an overlapping send.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        result.skipped++;
        continue;
      }
      throw error;
    }
    ready.push({
      deliveryId,
      to: contact.key,
      email: renderFor(campaign, contact.key, values, ctx),
    });
  }
  if (ready.length === 0) return result;

  const ids = ready.map((r) => r.deliveryId);
  try {
    await (ctx.sender ?? createCampaignSender()).sendBatch(
      ready.map(({ to, email }) => ({ to, email })),
    );
    await prisma.emailDelivery.updateMany({
      where: { id: { in: ids } },
      data: { status: "SENT", sentAt: new Date() },
    });
    result.sent += ready.length;
  } catch (error) {
    console.error("[email] campaign batch failed", campaignId, error);
    await prisma.emailDelivery.updateMany({
      where: { id: { in: ids } },
      data: {
        status: "FAILED",
        error:
          error instanceof Error ? error.message.slice(0, 300) : "Send failed",
      },
    });
    result.failed += ready.length;
  }
  return result;
}

/**
 * "Send me a test": the email with sample values (Priya, WEI4821) to one
 * address, subject marked [Test]. Saves nothing.
 */
export async function sendEmailCampaignTest(
  input: {
    subject: string;
    preheader: string;
    html: string;
    kind: EmailKind;
    to: string;
  },
  ctx: EmailSendContext,
): Promise<boolean> {
  const base = ctx.siteUrl.replace(/\/$/, "");
  const email = renderCampaignEmail({
    subject: `[Test] ${input.subject}`,
    preheader: input.preheader,
    html: input.html,
    values: EMAIL_SAMPLE_VALUES,
    marketing: input.kind === "MARKETING",
    unsubscribeUrl: `${base}/email/unsubscribe`,
    oneClickUnsubscribeUrl: `${base}/api/email/unsubscribe`,
  });
  try {
    await (ctx.sender ?? createCampaignSender()).send(input.to, email);
    return true;
  } catch (error) {
    console.error("[email] test send failed", error);
    return false;
  }
}

// ---------- Log ----------

export interface EmailCampaignRow {
  id: string;
  subject: string;
  kind: EmailKind;
  audienceLabel: string;
  plannedCount: number;
  createdAt: Date;
  sentBy: string | null;
  sent: number;
  failed: number;
  /** Claimed but not finished (a send in progress or cut off). */
  sending: number;
}

async function deliveryCounts(ids: string[]) {
  const grouped = ids.length
    ? await prisma.emailDelivery.groupBy({
        by: ["campaignId", "status"],
        where: { campaignId: { in: ids } },
        _count: { _all: true },
      })
    : [];
  const out = new Map<
    string,
    { sent: number; failed: number; sending: number }
  >();
  for (const g of grouped) {
    const c = out.get(g.campaignId) ?? { sent: 0, failed: 0, sending: 0 };
    if (g.status === "SENT") c.sent += g._count._all;
    else if (g.status === "FAILED") c.failed += g._count._all;
    else c.sending += g._count._all;
    out.set(g.campaignId, c);
  }
  return out;
}

export async function listEmailCampaigns(
  page: { skip: number; take: number },
  filters: { search?: string; kind?: EmailKind } = {},
): Promise<EmailCampaignRow[]> {
  const search = filters.search?.trim();
  const rows = await prisma.emailCampaign.findMany({
    where: {
      ...(filters.kind ? { kind: filters.kind } : {}),
      ...(search ? { subject: { contains: search, mode: "insensitive" } } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      subject: true,
      kind: true,
      audienceLabel: true,
      plannedCount: true,
      createdAt: true,
      createdById: true,
    },
    ...page,
  });
  const staffIds = [
    ...new Set(rows.map((r) => r.createdById).filter(Boolean)),
  ] as string[];
  const [counts, staff] = await Promise.all([
    deliveryCounts(rows.map((r) => r.id)),
    staffIds.length
      ? prisma.staffUser.findMany({
          where: { id: { in: staffIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);
  const names = new Map(staff.map((s) => [s.id, s.name]));
  return rows.map(({ createdById, ...row }) => ({
    ...row,
    sentBy: createdById ? (names.get(createdById) ?? null) : null,
    ...(counts.get(row.id) ?? { sent: 0, failed: 0, sending: 0 }),
  }));
}

export interface EmailCampaignDetail extends EmailCampaignRow {
  preheader: string;
  html: string;
}

export async function getEmailCampaign(
  id: string,
): Promise<EmailCampaignDetail | null> {
  const row = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!row) return null;
  const [counts, staff] = await Promise.all([
    deliveryCounts([id]),
    row.createdById
      ? prisma.staffUser.findUnique({
          where: { id: row.createdById },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);
  return {
    id: row.id,
    subject: row.subject,
    preheader: row.preheader,
    html: row.html,
    kind: row.kind,
    audienceLabel: row.audienceLabel,
    plannedCount: row.plannedCount,
    createdAt: row.createdAt,
    sentBy: staff?.name ?? null,
    ...(counts.get(id) ?? { sent: 0, failed: 0, sending: 0 }),
  };
}

/** Addresses that failed in a campaign, to send to again. */
export async function failedEmailKeys(campaignId: string): Promise<string[]> {
  const rows = await prisma.emailDelivery.findMany({
    where: { campaignId, status: "FAILED" },
    select: { email: true },
  });
  return rows.map((r) => r.email);
}

/**
 * Lets failed addresses be sent again: their failed rows are removed so the
 * next batch can claim them.
 */
export async function releaseFailedEmails(
  campaignId: string,
  actor: AuditActor,
): Promise<string[]> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.emailDelivery.findMany({
      where: { campaignId, status: "FAILED" },
      select: { id: true, email: true },
    });
    if (rows.length === 0) return [];
    await tx.emailDelivery.deleteMany({
      where: { id: { in: rows.map((r) => r.id) }, status: "FAILED" },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "email.campaign.retry",
        entityType: "EmailCampaign",
        entityId: campaignId,
        afterState: { retried: rows.length },
      },
      tx,
    );
    return rows.map((r) => r.email);
  });
}
