// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const siteMode = vi.hoisted(() => ({ value: "PREORDERS", down: false }));
vi.mock("@onwei/core", () => ({
  getSiteSetting: async () => {
    if (siteMode.down) throw new Error("database unreachable");
    return { siteMode: siteMode.value, showBlogOnWaitlist: false };
  },
}));

const { proxy, _resetProxyForTests } = await import("./proxy");

function request(path: string, cookie?: string) {
  return new NextRequest(new URL(path, "https://www.onwei.in"), {
    headers: cookie ? { cookie } : {},
  });
}

describe("proxy", () => {
  beforeEach(() => {
    siteMode.value = "PREORDERS";
    siteMode.down = false;
    _resetProxyForTests();
  });

  // My Account shows the sign-in box itself when signed out: a redirect here
  // was remembered from page checks made while signed out and bounced
  // between /login and /account after signing in (2026-12-11).
  it("lets a signed-out visitor reach /account (no redirect)", async () => {
    const res = await proxy(request("/account"));
    expect(res.headers.get("location")).toBeNull();
  });

  it("still sends everyone to the waitlist page in waitlist mode", async () => {
    siteMode.value = "WAITLIST";
    const res = await proxy(request("/account"));
    expect(res.headers.get("location")).toBe("https://www.onwei.in/ontheway");
  });

  // A database blip used to send everyone, payment confirmations included,
  // to the waitlist page (audit 2026-12-12).
  it("keeps the last known mode when the database is down", async () => {
    await proxy(request("/"));
    siteMode.down = true;
    const page = await proxy(request("/collection/pilates"));
    expect(page.headers.get("location")).toBeNull();
    const api = await proxy(request("/api/checkout/verify"));
    expect(api.headers.get("location")).toBeNull();
  });

  it("lets API calls through when the mode was never read", async () => {
    siteMode.down = true;
    const api = await proxy(request("/api/checkout/verify"));
    expect(api.headers.get("location")).toBeNull();
    const page = await proxy(request("/"));
    expect(page.headers.get("location")).toBe("https://www.onwei.in/ontheway");
  });

  it("still gates pages in waitlist mode during an outage", async () => {
    siteMode.value = "WAITLIST";
    await proxy(request("/ontheway"));
    siteMode.down = true;
    const res = await proxy(request("/account"));
    expect(res.headers.get("location")).toBe("https://www.onwei.in/ontheway");
  });
});
