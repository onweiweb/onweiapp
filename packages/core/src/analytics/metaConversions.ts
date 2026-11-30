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

export function buildLeadPayload(
  input: MetaLeadInput,
  testEventCode?: string,
): Record<string, unknown> {
  const userData: Record<string, unknown> = {};
  const em = hashEmail(input.email);
  const ph = hashPhone(input.phone);
  if (em) userData.em = [em];
  if (ph) userData.ph = [ph];
  if (input.ip) userData.client_ip_address = input.ip;
  if (input.userAgent) userData.client_user_agent = input.userAgent;
  if (input.fbp) userData.fbp = input.fbp;
  if (input.fbc) userData.fbc = input.fbc;

  const event: Record<string, unknown> = {
    event_name: "Lead",
    event_time: Math.floor((input.now ?? new Date()).getTime() / 1000),
    event_id: input.eventId,
    action_source: "website",
    user_data: userData,
  };
  if (input.sourceUrl) event.event_source_url = input.sourceUrl;
  if (input.contentName)
    event.custom_data = { content_name: input.contentName };

  const payload: Record<string, unknown> = { data: [event] };
  if (testEventCode) payload.test_event_code = testEventCode;
  return payload;
}

/**
 * Sends one signup to Meta. Does nothing when the pixel id or token isn't
 * set. Never throws: a Meta problem must not break a signup.
 */
export async function sendMetaLead(
  input: MetaLeadInput,
  deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<boolean> {
  const env = deps.env ?? process.env;
  const pixelId = env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const token = env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!pixelId || !token || !input.eventId) return false;
  const payload = buildLeadPayload(
    input,
    env.META_TEST_EVENT_CODE?.trim() || undefined,
  );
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
