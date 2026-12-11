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

describe("proxy: signed-out visitors and My Account", () => {
  beforeEach(() => {
    siteMode.value = "PREORDERS";
  });

  it("sends a signed-out visitor from /account straight to sign-in", async () => {
    const res = await proxy(request("/account"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://www.onwei.in/login?next=%2Faccount",
    );
  });

  it("keeps the order page as the place to come back to", async () => {
    const res = await proxy(request("/account/orders/ONW1021"));
    expect(new URL(res.headers.get("location")!).searchParams.get("next")).toBe(
      "/account/orders/ONW1021",
    );
  });

  it("lets a visitor with a session cookie through to the page", async () => {
    const res = await proxy(request("/account", "onwei_session=abc"));
    expect(res.headers.get("location")).toBeNull();
  });

  it("leaves other pages alone", async () => {
    const res = await proxy(request("/accounting"));
    expect(res.headers.get("location")).toBeNull();
  });

  it("still sends everyone to the waitlist page in waitlist mode", async () => {
    siteMode.value = "WAITLIST";
    const res = await proxy(request("/account"));
    expect(res.headers.get("location")).toBe("https://www.onwei.in/ontheway");
  });
});
