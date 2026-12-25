// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const siteMode = vi.hoisted(() => ({ value: "PREORDERS", down: false }));
vi.mock("@onwei/core", () => ({
  getSiteSetting: async () => {
    if (siteMode.down) throw new Error("database unreachable");
    return { siteMode: siteMode.value, showBlogOnWaitlist: false };
  },
  fbcFromClickId: (id: string) => `fb.1.1700000000000.${id}`,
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

  it("sends a doubled WhatsApp order link to the order", async () => {
    const res = await proxy(
      request("/account/orders/https://www.onwei.in/account/orders/ONW1021"),
    );
    expect(res.headers.get("location")).toBe(
      "https://www.onwei.in/account/orders/ONW1021",
    );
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

  // Meta's click id saved by our server on an ad landing (90 days), so a sale
  // a week later is still credited to the ad (2026-12-16).
  it("saves Meta's click cookies when a visitor lands from an ad", async () => {
    const res = await proxy(request("/?fbclid=IwAR123"));
    expect(res.cookies.get("_fbc")?.value).toBe("fb.1.1700000000000.IwAR123");
    expect(res.cookies.get("_fbc")?.maxAge).toBe(90 * 24 * 60 * 60);
    expect(res.cookies.get("_fbp")?.value).toMatch(/^fb\.1\.\d+\.\d+$/);
  });

  it("sets no cookies on normal pages or after Decline", async () => {
    expect((await proxy(request("/"))).cookies.get("_fbc")).toBeUndefined();
    const declined = await proxy(
      request("/?fbclid=IwAR123", "onwei_cookie_choice=denied"),
    );
    expect(declined.cookies.get("_fbc")).toBeUndefined();
  });

  it("turns the staff Meta test mode on and off for this browser", async () => {
    const on = await proxy(request("/?meta_test=on"));
    expect(on.cookies.get("onwei_meta_test")?.value).toBe("1");
    const off = await proxy(request("/?meta_test=off"));
    expect(off.cookies.get("onwei_meta_test")?.maxAge).toBe(0);
  });
});
