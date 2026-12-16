import { createHash } from "node:crypto";

// Meta Conversions API: tells Meta about a signup from our server, so ads can
// count it even when the browser pixel is blocked. The browser pixel sends the
// same event with the same event id, and Meta keeps only one of the two.

const GRAPH_VERSION = "v21.0";

export interface MetaLeadInput extends MetaUserInput {
  /** Same id the browser pixel used, so Meta counts the signup once. */
  eventId: string;
  /** Page the signup happened on. */
  sourceUrl?: string | null;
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

/** Meta's rule for names: lowercase letters only (accents kept). */
function cleanName(value: string | null | undefined): string | null {
  const clean = value
    ?.trim()
    .toLowerCase()
    .replace(/[^\p{L}]/gu, "");
  return clean ? clean : null;
}

/** Meta's rule for city and state: lowercase, no spaces or punctuation. */
function cleanPlace(value: string | null | undefined): string | null {
  const clean = value
    ?.trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
  return clean ? clean : null;
}

/** "Asha Rao Kumar" into first "asha" and last "kumar". */
export function splitName(full: string | null | undefined): {
  firstName: string | null;
  lastName: string | null;
} {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: null, lastName: null };
  return {
    firstName: parts[0]!,
    lastName: parts.length > 1 ? parts[parts.length - 1]! : null,
  };
}

/** Two-letter country code Meta wants ("in"), from what an address holds. */
function cleanCountry(value: string | null | undefined): string | null {
  const clean = value?.trim().toLowerCase() ?? "";
  if (!clean) return null;
  if (clean === "india") return "in";
  return /^[a-z]{2}$/.test(clean) ? clean : null;
}

const hashed = (value: string | null) => (value ? [sha256(value)] : null);

/** Meta's user details from what we know, hashed where Meta asks. */
export function userDataOf(input: MetaUserInput): Record<string, unknown> {
  const userData: Record<string, unknown> = {};
  const fields: [string, string[] | null][] = [
    ["em", hashEmail(input.email) ? [hashEmail(input.email)!] : null],
    ["ph", hashPhone(input.phone) ? [hashPhone(input.phone)!] : null],
    ["fn", hashed(cleanName(input.firstName))],
    ["ln", hashed(cleanName(input.lastName))],
    ["ct", hashed(cleanPlace(input.city))],
    ["st", hashed(cleanPlace(input.state))],
    ["zp", hashed(input.zip?.replace(/\s+/g, "").toLowerCase() || null)],
    ["country", hashed(cleanCountry(input.country))],
    ["external_id", input.externalId ? [sha256(input.externalId)] : null],
  ];
  for (const [key, value] of fields) if (value) userData[key] = value;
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
  firstName?: string | null;
  lastName?: string | null;
  city?: string | null;
  state?: string | null;
  /** PIN code. */
  zip?: string | null;
  /** "IN" or "India". */
  country?: string | null;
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
    actionSource?: "website" | "system_generated";
  },
  testEventCode?: string,
): Record<string, unknown> {
  const event: Record<string, unknown> = {
    event_name: eventName,
    event_time: Math.floor((input.now ?? new Date()).getTime() / 1000),
    event_id: input.eventId,
    action_source: input.actionSource ?? "website",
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

/** What Meta said to one send. */
export interface MetaSendResult {
  ok: boolean;
  /** No pixel id or token set: nothing was sent. */
  notSetUp?: boolean;
  /** HTTP status, when Meta answered. */
  status?: number;
  /** Meta's reason, short. */
  error?: string;
  /** Worth trying again later (Meta down, busy or unreachable). */
  retryable?: boolean;
}

/** Sends one ready payload to Meta. Never throws. */
export async function sendMetaRequest(
  payload: Record<string, unknown>,
  deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<MetaSendResult> {
  const env = deps.env ?? process.env;
  const pixelId = env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const token = env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!pixelId || !token) return { ok: false, notSetUp: true };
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
    if (response.ok) return { ok: true, status: response.status };
    const text = await response.text().catch(() => "");
    let message = text.slice(0, 300);
    try {
      const body = JSON.parse(text) as {
        error?: { message?: string; error_user_msg?: string };
      };
      message = body.error?.error_user_msg ?? body.error?.message ?? message;
    } catch {
      // Not JSON: keep the text.
    }
    console.error("[meta] conversions API refused", response.status, message);
    return {
      ok: false,
      status: response.status,
      error: message.slice(0, 300),
      retryable: response.status >= 500 || response.status === 429,
    };
  } catch (error) {
    console.error("[meta] conversions API failed", error);
    return {
      ok: false,
      error:
        error instanceof Error ? error.message.slice(0, 300) : "unreachable",
      retryable: true,
    };
  }
}

/** Posts one payload to Meta. Never throws; false when it didn't go. */
export async function postMetaPayload(
  build: (testEventCode?: string) => Record<string, unknown>,
  deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<boolean> {
  const env = deps.env ?? process.env;
  const payload = build(env.META_TEST_EVENT_CODE?.trim() || undefined);
  return (await sendMetaRequest(payload, deps)).ok;
}

/**
 * Sends one signup to Meta. Does nothing when the pixel id or token isn't
 * set. Never throws: a Meta problem must not break a signup.
 */
export async function sendMetaLead(
  input: MetaLeadInput,
  deps: import("./metaEvents").MetaSendDeps = {},
): Promise<boolean> {
  if (!input.eventId) return false;
  // Through the one sender, so signups are recorded like every other event.
  const { sendMetaEvent } = await import("./metaEvents");
  const {
    eventId,
    sourceUrl,
    contentName,
    now,
    ip,
    userAgent,
    fbp,
    fbc,
    ...user
  } = input;
  return sendMetaEvent(
    {
      eventName: "Lead",
      eventId,
      context: {
        ip: ip ?? null,
        userAgent: userAgent ?? null,
        fbp: fbp ?? null,
        fbc: fbc ?? null,
        sourceUrl: sourceUrl ?? null,
      },
      user,
      now,
      customData: contentName ? { content_name: contentName } : undefined,
    },
    deps,
  );
}

/** Meta's click cookie value made from an ad link's fbclid. */
export function fbcFromClickId(
  fbclid: string | null | undefined,
  now: Date = new Date(),
): string | null {
  const clean = fbclid?.trim();
  if (!clean || clean.length > 500 || !/^[\w.-]+$/.test(clean)) return null;
  return `fb.1.${now.getTime()}.${clean}`;
}

/** Meta's cookies and the page, read from a request the browser sent. */
export function metaRequestContext(request: Request): {
  userAgent: string | null;
  fbp: string | null;
  fbc: string | null;
  sourceUrl: string | null;
} {
  const cookies = request.headers.get("cookie") ?? "";
  const read = (name: string) => {
    const match = cookies.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]!);
    } catch {
      return match[1]!;
    }
  };
  const sourceUrl = request.headers.get("referer");
  // No click cookie yet (pixel still loading): the ad's click id may still
  // be on the page's address.
  let fbc = read("_fbc");
  if (!fbc && sourceUrl) {
    try {
      fbc = fbcFromClickId(new URL(sourceUrl).searchParams.get("fbclid"));
    } catch {
      // Not a full address.
    }
  }
  return {
    userAgent: request.headers.get("user-agent"),
    fbp: read("_fbp"),
    fbc,
    sourceUrl,
  };
}

/** Our cookie with the signed-in shopper's hashed details, for the pixel. */
export const META_MATCH_COOKIE = "onwei_mm";

/**
 * Manual advanced matching for the browser pixel: the same hashed values the
 * server sends (email, phone, name, city, state, PIN, country, our id), as
 * fbq("init", id, values) takes them. The pixel sends hashed values as they
 * are. Empty when we know nothing.
 */
export function metaMatchForPixel(user: MetaUserInput): Record<string, string> {
  const data = userDataOf({
    ...user,
    ip: null,
    userAgent: null,
    fbp: null,
    fbc: null,
  });
  const match: Record<string, string> = {};
  for (const [key, value] of Object.entries(data))
    if (Array.isArray(value) && typeof value[0] === "string")
      match[key] = value[0];
  return match;
}
