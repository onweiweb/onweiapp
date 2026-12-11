import { createHash } from "node:crypto";

// Meta Conversions API: tells Meta about a signup from our server, so ads can
// count it even when the browser pixel is blocked. The browser pixel sends the
// same event with the same event id, and Meta keeps only one of the two.

const GRAPH_VERSION = "v21.0";

export interface MetaLeadInput {
  /** Same id the browser pixel used, so Meta counts the signup once. */
  eventId: string;
  email?: string | null;
  /** E.164, e.g. +919876543210. */
  phone?: string | null;
  /** Page the signup happened on. */
  sourceUrl?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  /** Meta's own cookies, sent as they are. */
  fbp?: string | null;
  fbc?: string | null;
  /** Which form, e.g. "waitlist" or "insider_application". */
  contentName?: string;
  now?: Date;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Meta wants the email trimmed and lowercased before hashing. */
export function hashEmail(email: string | null | undefined): string | null {
  const clean = email?.trim().toLowerCase();
  return clean ? sha256(clean) : null;
}

/** Meta wants digits only, with the country code, before hashing. */
export function hashPhone(phone: string | null | undefined): string | null {
  let digits = phone?.replace(/\D/g, "") ?? "";
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 8 ? sha256(digits) : null;
}

/** Meta's user details from what we know, hashed where Meta asks. */
function userDataOf(input: MetaUserInput): Record<string, unknown> {
  const userData: Record<string, unknown> = {};
  const em = hashEmail(input.email);
  const ph = hashPhone(input.phone);
  if (em) userData.em = [em];
  if (ph) userData.ph = [ph];
  if (input.externalId) userData.external_id = [sha256(input.externalId)];
  if (input.ip) userData.client_ip_address = input.ip;
  if (input.userAgent) userData.client_user_agent = input.userAgent;
  if (input.fbp) userData.fbp = input.fbp;
  if (input.fbc) userData.fbc = input.fbc;
  return userData;
}

export interface MetaUserInput {
  email?: string | null;
  /** E.164, e.g. +919876543210. */
  phone?: string | null;
  /** Our own id for the person (hashed before sending). */
  externalId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
}

/** One standard event (Lead, Purchase…) in the shape Meta expects. */
export function buildEventPayload(
  eventName: string,
  input: MetaUserInput & {
    eventId: string;
    sourceUrl?: string | null;
    now?: Date;
    customData?: Record<string, unknown>;
  },
  testEventCode?: string,
): Record<string, unknown> {
  const event: Record<string, unknown> = {
    event_name: eventName,
    event_time: Math.floor((input.now ?? new Date()).getTime() / 1000),
    event_id: input.eventId,
    action_source: "website",
    user_data: userDataOf(input),
  };
  if (input.sourceUrl) event.event_source_url = input.sourceUrl;
  if (input.customData && Object.keys(input.customData).length)
    event.custom_data = input.customData;
  const payload: Record<string, unknown> = { data: [event] };
  if (testEventCode) payload.test_event_code = testEventCode;
  return payload;
}

export function buildLeadPayload(
  input: MetaLeadInput,
  testEventCode?: string,
): Record<string, unknown> {
  return buildEventPayload(
    "Lead",
    {
      ...input,
      customData: input.contentName
        ? { content_name: input.contentName }
        : undefined,
    },
    testEventCode,
  );
}

/** Posts one payload to Meta. Never throws; false when it didn't go. */
export async function postMetaPayload(
  build: (testEventCode?: string) => Record<string, unknown>,
  deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<boolean> {
  const env = deps.env ?? process.env;
  const pixelId = env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const token = env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!pixelId || !token) return false;
  const payload = build(env.META_TEST_EVENT_CODE?.trim() || undefined);
  try {
    const response = await (deps.fetch ?? fetch)(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error(
        "[meta] conversions API refused",
        response.status,
        text.slice(0, 300),
      );
      return false;
    }
    return true;
  } catch (error) {
    console.error("[meta] conversions API failed", error);
    return false;
  }
}

/**
 * Sends one signup to Meta. Does nothing when the pixel id or token isn't
 * set. Never throws: a Meta problem must not break a signup.
 */
export async function sendMetaLead(
  input: MetaLeadInput,
  deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<boolean> {
  if (!input.eventId) return false;
  return postMetaPayload((code) => buildLeadPayload(input, code), deps);
}

/** Meta's cookies and the page, read from a signup request. */
export function metaRequestContext(request: Request): {
  userAgent: string | null;
  fbp: string | null;
  fbc: string | null;
  sourceUrl: string | null;
} {
  const cookies = request.headers.get("cookie") ?? "";
  const read = (name: string) => {
    const match = cookies.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    return match ? decodeURIComponent(match[1]!) : null;
  };
  return {
    userAgent: request.headers.get("user-agent"),
    fbp: read("_fbp"),
    fbc: read("_fbc"),
    sourceUrl: request.headers.get("referer"),
  };
}
