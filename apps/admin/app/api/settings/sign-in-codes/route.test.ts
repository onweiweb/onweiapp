// @vitest-environment node
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateSiteSetting = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  updateSiteSetting: (...args: unknown[]) => updateSiteSetting(...args),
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

vi.mock("../../_lib/triggerCatalogRevalidate", () => ({
  triggerCatalogRevalidate: vi.fn(),
}));

import { PATCH } from "./route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/settings/sign-in-codes", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  );
}

describe("PATCH /api/settings/sign-in-codes", () => {
  beforeEach(() => {
    updateSiteSetting.mockReset();
    permissions = ["settings:manage"];
  });

  it("saves the three switches", async () => {
    const response = await patch({ email: true, sms: true, whatsapp: false });
    expect(response.status).toBe(200);
    expect(updateSiteSetting).toHaveBeenCalledWith(
      { signInEmail: true, signInSms: true, signInWhatsapp: false },
      { staffUserId: "staff-1" },
    );
  });

  it("refuses to switch every way off", async () => {
    const response = await patch({ email: false, sms: false, whatsapp: false });
    expect(response.status).toBe(400);
    expect(updateSiteSetting).not.toHaveBeenCalled();
  });

  it("needs settings:manage", async () => {
    permissions = [];
    const response = await patch({ email: true, sms: true, whatsapp: true });
    expect(response.status).toBe(403);
  });
});
