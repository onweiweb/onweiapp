import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed links that let staff see unpublished Site text on the storefront.
 * Admin signs, the web app checks, both with the REVALIDATE_SECRET they
 * already share (a "site-preview:" prefix keeps it apart from other uses).
 * A link works for 10 minutes and only for the page it names.
 */
const PREVIEW_MINUTES = 10;

function sign(payload: string, secret: string): string {
  return createHmac("sha256", `site-preview:${secret}`)
    .update(payload)
    .digest("base64url");
}

/** A storefront path we are willing to send someone to after preview. */
export function isSafePreviewPath(path: string): boolean {
  return (
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.includes("\\") &&
    !path.startsWith("/api/") &&
    path.length <= 300
  );
}

export function createPreviewToken(
  path: string,
  secret: string,
  now = Date.now(),
): string {
  const payload = Buffer.from(
    JSON.stringify({ p: path, e: now + PREVIEW_MINUTES * 60_000 }),
  ).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export type PreviewTokenCheck =
  { ok: true; path: string } | { ok: false; reason: "INVALID" | "EXPIRED" };

export function verifyPreviewToken(
  token: string,
  secret: string,
  now = Date.now(),
): PreviewTokenCheck {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return { ok: false, reason: "INVALID" };
  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return { ok: false, reason: "INVALID" };
  }
  let data: { p?: unknown; e?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "INVALID" };
  }
  if (typeof data.p !== "string" || typeof data.e !== "number") {
    return { ok: false, reason: "INVALID" };
  }
  if (!isSafePreviewPath(data.p)) return { ok: false, reason: "INVALID" };
  if (data.e < now) return { ok: false, reason: "EXPIRED" };
  return { ok: true, path: data.p };
}
