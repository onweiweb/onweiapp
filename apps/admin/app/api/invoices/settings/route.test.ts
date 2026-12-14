// @vitest-environment node
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateInvoiceSettings = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  updateInvoiceSettings: (...args: unknown[]) => updateInvoiceSettings(...args),
}));

let permissions: string[] = [];
vi.mock("../../_lib/requireStaffSession", () => ({
  requireStaffSession: async (_request: Request, permission?: string) =>
    permission && !permissions.includes(permission)
      ? {
          ok: false,
          response: NextResponse.json({ ok: false }, { status: 403 }),
        }
      : { ok: true, context: { staffUserId: "staff-1", permissions } },
}));

import { InvoiceSettingsError } from "@onwei/core";
import { PATCH } from "./route";

const BODY = {
  enabled: true,
  gstin: "36ABCDE1234F1Z5",
  legalName: null,
  address: null,
  prefix: "ONW",
  creditPrefix: "ONWCN",
  defaultHsn: "9506",
  defaultGstRate: 18,
  trigger: "DELIVERED",
  emailInvoice: true,
  startFrom: "",
  footerNote: null,
  signatory: null,
};

const patch = (body: unknown) =>
  PATCH(
    new Request("http://localhost/api/invoices/settings", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  );

describe("PATCH /api/invoices/settings", () => {
  beforeEach(() => {
    permissions = ["invoice:manage"];
    updateInvoiceSettings.mockReset().mockResolvedValue(undefined);
  });

  it("saves the settings", async () => {
    expect((await patch(BODY)).status).toBe(200);
    expect(updateInvoiceSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        gstin: "36ABCDE1234F1Z5",
        startFrom: null,
        trigger: "DELIVERED",
      }),
      { staffUserId: "staff-1" },
    );
  });

  it("shows the plain message for a wrong GSTIN", async () => {
    updateInvoiceSettings.mockRejectedValue(
      new InvoiceSettingsError("That GSTIN doesn't look right."),
    );
    const response = await patch({ ...BODY, gstin: "123" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/GSTIN/);
  });

  it("rejects a bad HSN before saving", async () => {
    expect((await patch({ ...BODY, defaultHsn: "12" })).status).toBe(400);
    expect(updateInvoiceSettings).not.toHaveBeenCalled();
  });

  it("refuses staff who can't manage invoices", async () => {
    permissions = [];
    expect((await patch(BODY)).status).toBe(403);
  });
});
