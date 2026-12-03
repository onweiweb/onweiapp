import { failureCodeOf, failureKindOf } from "./failures";
import { prisma, type WhatsAppPurpose } from "@onwei/database";
import {
  readGupshupConfig,
  sendGupshupTemplate,
  type GupshupConfig,
} from "./gupshupClient";
import { getSiteSetting } from "../../settings/siteSetting";
import { publicSiteUrl } from "./memberValues";
import {
  WHATSAPP_PURPOSES,
  buildTemplateParams,
  type TemplatePurpose,
} from "./purposes";
import { shortIndianDate } from "./values";

const SITE_WIDE_KEYS = [
  "insidersLink",
  "siteLink",
  "preorderDate",
  "publicLaunchDate",
];

/**
 * Links and dates any message (except the sign-in code) can use. Only read
 * when the template asks for one, so most sends skip the settings lookup.
 */
export async function siteWideValues(
  variables: readonly string[],
): Promise<Record<string, string | undefined>> {
  if (!variables.some((key) => SITE_WIDE_KEYS.includes(key))) return {};
  const site = publicSiteUrl();
  const setting = await getSiteSetting();
  return {
    siteLink: site,
    insidersLink: `${site}/insiders`,
    preorderDate: shortIndianDate(setting.launchAt),
    publicLaunchDate: setting.publicLaunchAt
      ? shortIndianDate(setting.publicLaunchAt)
      : undefined,
  };
}

export interface SendWhatsAppInput {
  purpose: TemplatePurpose;
  /** E.164 */
  phone: string;
  values: Record<string, string | undefined>;
  waitlistEntryId?: string;
  customerId?: string;
}

export type SendWhatsAppResult =
  | { status: "sent"; messageId: string }
  | {
      status: "skipped";
      reason: "NOT_CONFIGURED" | "TEMPLATE_OFF" | "OPTED_OUT" | "MISSING_VALUE";
    }
  | { status: "failed"; reason: string };

export interface SendWhatsAppOptions {
  config?: GupshupConfig | null;
  fetchImpl?: typeof fetch;
}

type TemplateRow = NonNullable<
  Awaited<ReturnType<typeof prisma.whatsAppTemplate.findUnique>>
>;

/**
 * WhatsApp sign-in (authentication) templates always carry the code twice:
 * in the text and in the Copy code button. If only one value was set up,
 * the button got nothing and WhatsApp refused the send ("must be exactly 6
 * numeric digits"), so the code is repeated for the button.
 */
export function signInParams(
  purpose: WhatsAppPurpose,
  params: string[] | null,
): string[] | null {
  if (!params || purpose !== "SIGN_IN_CODE") return params;
  if (params.length === 1) return [params[0]!, params[0]!];
  return params;
}

/** A template can send when it is on, has an id, and has its image if it needs one. */
export function templateReady(template: TemplateRow | null): boolean {
  if (!template || !template.isActive || !template.gupshupTemplateId.trim()) {
    return false;
  }
  if (template.headerType === "IMAGE" && !template.headerImageUrl) {
    return false;
  }
  return template.variables.length > 0;
}

/** True when this kind of message would actually go out right now. */
export async function whatsAppAvailableFor(
  purpose: TemplatePurpose,
  config: GupshupConfig | null = readGupshupConfig(),
): Promise<boolean> {
  if (!config) return false;
  const template = await prisma.whatsAppTemplate.findUnique({
    where: { purpose },
  });
  return templateReady(template);
}

export async function isOptedOut(phone: string): Promise<boolean> {
  const row = await prisma.whatsAppOptOut.findUnique({
    where: { phone },
    select: { phone: true },
  });
  return row !== null;
}

/**
 * Sends one WhatsApp template message and logs it. Never throws: callers
 * (signup, sign-in, the Insider send) carry on whatever happens here.
 * `force` sends a template that is switched off, for the admin test.
 */
export async function sendWhatsApp(
  input: SendWhatsAppInput,
  options: SendWhatsAppOptions & { force?: boolean } = {},
): Promise<SendWhatsAppResult> {
  try {
    const config =
      options.config === undefined ? readGupshupConfig() : options.config;
    if (!config) return { status: "skipped", reason: "NOT_CONFIGURED" };

    const template = await prisma.whatsAppTemplate.findUnique({
      where: { purpose: input.purpose },
    });
    const ready = options.force
      ? templateReady(template ? { ...template, isActive: true } : null)
      : templateReady(template);
    if (!template || !ready) {
      return { status: "skipped", reason: "TEMPLATE_OFF" };
    }

    const info = WHATSAPP_PURPOSES[input.purpose];
    if (info.respectsOptOut && (await isOptedOut(input.phone))) {
      return { status: "skipped", reason: "OPTED_OUT" };
    }

    const values =
      input.purpose === "SIGN_IN_CODE"
        ? input.values
        : {
            ...(await siteWideValues(template.variables)),
            ...input.values,
          };
    const params = signInParams(
      input.purpose,
      buildTemplateParams(template.variables, values),
    );
    if (!params) return { status: "skipped", reason: "MISSING_VALUE" };

    return await deliverTemplate(
      {
        purpose: input.purpose,
        phone: input.phone,
        templateId: template.gupshupTemplateId.trim(),
        templateName: template.templateName.trim() || null,
        params,
        imageUrl:
          template.headerType === "IMAGE" && info.allowsImage
            ? template.headerImageUrl
            : null,
        waitlistEntryId: input.waitlistEntryId,
        customerId: input.customerId,
      },
      config,
      options.fetchImpl,
    );
  } catch (error) {
    console.error("[whatsapp] send error", input.purpose, error);
    return { status: "failed", reason: "Unexpected error" };
  }
}

export interface DeliverTemplateInput {
  purpose: WhatsAppPurpose;
  /** E.164 */
  phone: string;
  templateId: string;
  templateName: string | null;
  params: string[];
  imageUrl?: string | null;
  waitlistEntryId?: string;
  customerId?: string;
  campaignId?: string;
}

/** Two retries, after 1s then 3s, when Gupshup says too many at once. */
const RATE_LIMIT_RETRY_MS = [1000, 3000];

/**
 * Logs one message as sending, asks Gupshup to send it, then marks it sent
 * or failed. Shared by the automatic messages and staff campaigns. The log
 * holds no params (they can carry codes and private link tokens).
 */
export async function deliverTemplate(
  input: DeliverTemplateInput,
  config: GupshupConfig,
  fetchImpl?: typeof fetch,
  /** Waits before each retry when Gupshup says 429 (too many at once). */
  retryDelaysMs: readonly number[] = RATE_LIMIT_RETRY_MS,
): Promise<Exclude<SendWhatsAppResult, { status: "skipped" }>> {
  const log = await prisma.whatsAppMessage.create({
    data: {
      purpose: input.purpose,
      phone: input.phone,
      templateName: input.templateName,
      waitlistEntryId: input.waitlistEntryId,
      customerId: input.customerId,
      campaignId: input.campaignId,
    },
    select: { id: true },
  });

  const message = {
    phone: input.phone,
    templateId: input.templateId,
    params: input.params,
    imageUrl: input.imageUrl ?? null,
  };
  let result = await sendGupshupTemplate(config, message, fetchImpl);
  for (const wait of retryDelaysMs) {
    if (
      result.ok ||
      failureKindOf(failureCodeOf(result.reason)) !== "RATE_LIMIT"
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    result = await sendGupshupTemplate(config, message, fetchImpl);
  }

  const now = new Date();
  if (result.ok) {
    await prisma.whatsAppMessage.update({
      where: { id: log.id },
      data: {
        status: "SENT",
        sentAt: now,
        providerMessageId: result.messageId,
      },
    });
    return { status: "sent", messageId: result.messageId };
  }
  await prisma.whatsAppMessage.update({
    where: { id: log.id },
    data: {
      status: "FAILED",
      failedAt: now,
      failureReason: result.reason,
      failureCode: failureCodeOf(result.reason),
    },
  });
  console.error("[whatsapp] send failed", input.purpose, result.reason);
  return { status: "failed", reason: result.reason };
}
