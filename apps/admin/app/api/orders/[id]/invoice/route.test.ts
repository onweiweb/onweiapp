// @vitest-environment node
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const issueInvoice = vi.fn();
const sendInvoiceEmail = vi.fn();
const getInvoiceSettings = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  issueInvoice: (...args: unknown[]) => issueInvoice(...args),
  sendInvoiceEmail: (...args: unknown[]) => sendInvoiceEmail(...args),
  getInvoiceSettings: () => getInvoiceSettings(),
}));

let permissions: string[] = [];
vi.mock("../../../_lib/requireStaffSession", () => ({
  requireStaffSession: async (_request: Request, permission?: string) =>
    permission && !permissions.includes(permission)
      ? {
          ok: false,
          response: NextResponse.json({ ok: false }, { status: 403 }),
        }
      : { ok: true, context: { staffUserId: "staff-1", permissions } },
}));

import { POST } from "./route";

const call = () =>
  POST(
    new Request("http://localhost/api/orders/o1/invoice", { method: "POST" }),
    {
      params: Promise.resolve({ id: "o1" }),
    },
  );

describe("POST /api/orders/[id]/invoice", () => {
  beforeEach(() => {
    permissions = ["invoice:manage"];
    issueInvoice.mockReset();
    sendInvoiceEmail.mockReset().mockResolvedValue(true);
    getInvoiceSettings.mockReset().mockResolvedValue({ emailInvoice: true });
  });

  it("issues the invoice and emails it", async () => {
    issueInvoice.mockResolvedValue({
      ok: true,
      invoiceId: "i1",
      number: "ONW/2627/00001",
      created: true,
    });
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      number: "ONW/2627/00001",
      emailed: true,
    });
    expect(issueInvoice).toHaveBeenCalledWith("o1", "staff-1");
  });

  it("doesn't email again when the order already had one", async () => {
    issueInvoice.mockResolvedValue({
      ok: true,
      invoiceId: "i1",
      number: "ONW/2627/00001",
      created: false,
    });
    await call();
    expect(sendInvoiceEmail).not.toHaveBeenCalled();
  });

  it("explains why it can't issue one", async () => {
    issueInvoice.mockResolvedValue({
      ok: false,
      message: "Add the business GSTIN in Invoices settings first.",
    });
    const response = await call();
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/GSTIN/);
  });

  it("refuses staff who can't manage invoices", async () => {
    permissions = ["order:view"];
    expect((await call()).status).toBe(403);
  });
});
