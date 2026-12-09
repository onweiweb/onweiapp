// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveWarrantyClaim = vi.fn();
let allowed = true;
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  checkWarrantyRateLimit: async () => ({ allowed }),
  saveWarrantyClaim: (...args: unknown[]) => saveWarrantyClaim(...args),
  getSiteSetting: async () => ({ contactEmail: null }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: () => undefined,
}));

import { POST } from "./route";

const GOOD = {
  fullName: "Asha Rao",
  email: "asha@example.com",
  phone: "9876543210",
  productId: "prod_1",
  orderNumber: "onw1234",
  issue: "Edge guard came off.",
  mediaUrls: ["https://abc.public.blob.vercel-storage.com/warranty/a.jpg"],
};

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/warranty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/warranty", () => {
  beforeEach(() => {
    allowed = true;
    saveWarrantyClaim.mockReset();
    saveWarrantyClaim.mockResolvedValue({ id: "c1", productName: "Mat" });
  });

  it("saves a good claim", async () => {
    const response = await post(GOOD);
    expect(response.status).toBe(200);
    expect(saveWarrantyClaim).toHaveBeenCalledWith(
      expect.objectContaining({
        orderNumber: "ONW1234",
        phone: "+919876543210",
        mediaUrls: GOOD.mediaUrls,
      }),
    );
  });

  it("explains missing fields and saves nothing", async () => {
    const response = await post({ ...GOOD, email: "", productId: "" });
    const body = (await response.json()) as {
      errors: Record<string, string>;
    };
    expect(response.status).toBe(400);
    expect(Object.keys(body.errors).sort()).toEqual(["email", "productId"]);
    expect(saveWarrantyClaim).not.toHaveBeenCalled();
  });

  it("refuses a product we don't sell", async () => {
    saveWarrantyClaim.mockResolvedValue(null);
    const response = await post(GOOD);
    expect(response.status).toBe(400);
  });

  it("slows down a flood of claims", async () => {
    allowed = false;
    expect((await post(GOOD)).status).toBe(429);
  });
});
