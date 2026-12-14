// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const customerInvoicePdf = vi.fn();
vi.mock("@onwei/core", () => ({
  customerInvoicePdf: (...args: unknown[]) => customerInvoicePdf(...args),
}));
let customerId: string | null = null;
vi.mock("../../../_lib/requestAuth", () => ({
  customerIdFrom: async () => customerId,
}));

import { GET } from "./route";

const get = (order = "ONW1021") =>
  GET(
    new Request(`http://localhost/api/account/orders/invoice?order=${order}`),
  );

describe("GET /api/account/orders/invoice", () => {
  beforeEach(() => {
    customerId = "c1";
    customerInvoicePdf.mockReset();
  });

  it("sends the customer's own invoice as a PDF", async () => {
    customerInvoicePdf.mockResolvedValue({
      filename: "Onwei-invoice-ONW-2627-00001.pdf",
      pdf: new Uint8Array([37, 80]),
    });
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(customerInvoicePdf).toHaveBeenCalledWith("c1", "ONW1021");
  });

  it("finds nothing for someone else's order (or no invoice yet)", async () => {
    customerInvoicePdf.mockResolvedValue(null);
    expect((await get()).status).toBe(404);
  });

  it("asks to sign in first", async () => {
    customerId = null;
    expect((await get()).status).toBe(401);
    expect(customerInvoicePdf).not.toHaveBeenCalled();
  });
});
