import { describe, expect, it } from "vitest";
import {
  createPreviewToken,
  isSafePreviewPath,
  verifyPreviewToken,
} from "./previewToken";

const SECRET = "test-secret";

describe("preview links", () => {
  it("accepts its own link for the page it names", () => {
    const token = createPreviewToken("/about", SECRET);
    expect(verifyPreviewToken(token, SECRET)).toEqual({
      ok: true,
      path: "/about",
    });
  });

  it("refuses another secret, edits and junk", () => {
    const token = createPreviewToken("/", SECRET);
    expect(verifyPreviewToken(token, "other")).toEqual({
      ok: false,
      reason: "INVALID",
    });
    const [payload, sig] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ p: "/checkout", e: Date.now() + 60_000 }),
    ).toString("base64url");
    expect(verifyPreviewToken(`${forged}.${sig}`, SECRET).ok).toBe(false);
    expect(verifyPreviewToken(`${payload}`, SECRET).ok).toBe(false);
    expect(verifyPreviewToken("", SECRET).ok).toBe(false);
  });

  it("expires after 10 minutes", () => {
    const start = Date.now();
    const token = createPreviewToken("/", SECRET, start);
    expect(verifyPreviewToken(token, SECRET, start + 9 * 60_000).ok).toBe(true);
    expect(verifyPreviewToken(token, SECRET, start + 11 * 60_000)).toEqual({
      ok: false,
      reason: "EXPIRED",
    });
  });

  it("only sends people to our own pages", () => {
    expect(isSafePreviewPath("/collection/all?x=1")).toBe(true);
    expect(isSafePreviewPath("//evil.example")).toBe(false);
    expect(isSafePreviewPath("https://evil.example")).toBe(false);
    expect(isSafePreviewPath("/\\evil.example")).toBe(false);
    expect(isSafePreviewPath("/api/revalidate")).toBe(false);
    const bad = createPreviewToken("https://evil.example", SECRET);
    expect(verifyPreviewToken(bad, SECRET).ok).toBe(false);
  });
});
