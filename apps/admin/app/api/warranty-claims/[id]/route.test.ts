// @vitest-environment node
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const setWarrantyClaimStatus = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  setWarrantyClaimStatus: (...args: unknown[]) =>
    setWarrantyClaimStatus(...args),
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

import { PATCH } from "./route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/warranty-claims/c1", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "c1" }) },
  );
}

describe("PATCH /api/warranty-claims/[id]", () => {
  beforeEach(() => {
    permissions = ["customer:view"];
    setWarrantyClaimStatus.mockReset();
    setWarrantyClaimStatus.mockResolvedValue({ ok: true });
  });

  it("approves a claim with a note", async () => {
    const response = await patch({
      from: "NEW",
      to: "APPROVED",
      staffNote: "Replace it",
    });
    expect(response.status).toBe(200);
    expect(setWarrantyClaimStatus).toHaveBeenCalledWith(
      "c1",
      { from: "NEW", to: "APPROVED", staffNote: "Replace it" },
      { staffUserId: "staff-1" },
    );
  });

  it("says so when someone else changed it first", async () => {
    setWarrantyClaimStatus.mockResolvedValue({ ok: false });
    expect((await patch({ from: "NEW", to: "DECLINED" })).status).toBe(409);
  });

  it("refuses staff without customer access", async () => {
    permissions = [];
    expect((await patch({ from: "NEW", to: "APPROVED" })).status).toBe(403);
  });
});
