// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const sendCheckoutReminder = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  sendCheckoutReminder: (...args: unknown[]) => sendCheckoutReminder(...args),
}));
vi.mock("../../../_lib/requireStaffSession", () => ({
  requireStaffSession: async () => ({
    ok: true,
    context: { staffUserId: "staff-1", permissions: ["order:updateStatus"] },
  }),
}));

import { POST } from "./route";

const post = () =>
  POST(
    new Request("http://localhost/api/orders/o1/checkout-reminder", {
      method: "POST",
    }),
    { params: Promise.resolve({ id: "o1" }) },
  );

describe("POST /api/orders/[id]/checkout-reminder", () => {
  beforeEach(() => sendCheckoutReminder.mockReset());

  it("sends the reminder for the order", async () => {
    sendCheckoutReminder.mockResolvedValue({ ok: true });
    const response = await post();
    expect(response.status).toBe(200);
    expect(sendCheckoutReminder).toHaveBeenCalledWith("o1", "staff-1");
  });

  it("explains in plain words when the shopper hasn't agreed", async () => {
    sendCheckoutReminder.mockResolvedValue({ ok: false, reason: "NO_CONSENT" });
    const response = await post();
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toMatch(/agreed to WhatsApp offers/);
  });
});
