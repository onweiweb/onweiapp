// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const siteMode = vi.hoisted(() => ({ value: "PREORDERS" }));
vi.mock("@onwei/core", () => ({
  getSiteSetting: async () => ({
    siteMode: siteMode.value,
    showBlogOnWaitlist: false,
  }),
}));

const { proxy } = await import("./proxy");

function request(path: string, cookie?: string) {
  return new NextRequest(new URL(path, "https://www.onwei.in"), {
    headers: cookie ? { cookie } : {},
  });
}

describe("proxy", () => {
  beforeEach(() => {
    siteMode.value = "PREORDERS";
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
});
