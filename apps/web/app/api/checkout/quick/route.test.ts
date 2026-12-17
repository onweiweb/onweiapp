// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getQuickCheckout = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  getQuickCheckout: (...args: unknown[]) => getQuickCheckout(...args),
}));
const customerIdFrom = vi.fn();
vi.mock("../../_lib/requestAuth", () => ({
  customerIdFrom: (...args: unknown[]) => customerIdFrom(...args),
}));

import { GET } from "./route";

const request = () => new Request("http://localhost/api/checkout/quick");

describe("GET /api/checkout/quick", () => {
  beforeEach(() => {
    getQuickCheckout.mockReset();
    customerIdFrom.mockReset();
  });

  it("gives the bag the full saved address and the order email", async () => {
    customerIdFrom.mockResolvedValue("c1");
    getQuickCheckout.mockResolvedValue({
      address: {
        id: "a1",
        fullName: "Test Buyer",
        phone: "+919876543210",
        line1: "14 Test Road",
        line2: null,
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400050",
        isDefault: true,
      },
      email: "buyer@example.test",
      name: "Test Buyer",
      phone: "+919876543210",
    });
    const response = await GET(request());
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      ok: true,
      address: {
        id: "a1",
        fullName: "Test Buyer",
        phone: "+919876543210",
        line1: "14 Test Road",
        line2: null,
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400050",
      },
      email: "buyer@example.test",
      name: "Test Buyer",
      phone: "+919876543210",
    });
    // Nothing beyond the address and contact (no ids of other rows, no flags).
    expect(Object.keys(body.address as object)).not.toContain("isDefault");
  });

  it("refuses when signed out", async () => {
    customerIdFrom.mockResolvedValue(null);
    const response = await GET(request());
    expect(response.status).toBe(401);
    expect(getQuickCheckout).not.toHaveBeenCalled();
  });
});
