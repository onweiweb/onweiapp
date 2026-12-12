// @vitest-environment node
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveShopOrder = vi.fn();
const setOnweiLoves = vi.fn();
const updateSiteSetting = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  saveShopOrder: (...a: unknown[]) => saveShopOrder(...a),
  setOnweiLoves: (...a: unknown[]) => setOnweiLoves(...a),
  updateSiteSetting: (...a: unknown[]) => updateSiteSetting(...a),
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

import { PUT as putOrder } from "./route";
import { PUT as putLoves } from "../[id]/onwei-loves/route";
import { PATCH as patchLabel } from "../pick-label/route";

function req(body: unknown, method = "PUT") {
  return new Request("http://localhost/api/x", {
    method,
    body: JSON.stringify(body),
  });
}

describe("shop order, Onwei loves and pill words", () => {
  beforeEach(() => {
    saveShopOrder.mockReset();
    setOnweiLoves.mockReset();
    updateSiteSetting.mockReset();
    permissions = ["product:update"];
  });

  it("saves a category's order", async () => {
    saveShopOrder.mockResolvedValue({ ok: true });
    const res = await putOrder(
      req({ categoryId: "c1", productIds: ["b", "a"] }),
    );
    expect(res.status).toBe(200);
    expect(saveShopOrder).toHaveBeenCalledWith("c1", ["b", "a"], {
      staffUserId: "staff-1",
    });
  });

  it("says so when the list changed since the page opened", async () => {
    saveShopOrder.mockResolvedValue({ ok: false, reason: "MISMATCH" });
    const res = await putOrder(req({ categoryId: "c1", productIds: ["a"] }));
    expect(res.status).toBe(409);
  });

  it("needs product:update", async () => {
    permissions = [];
    const res = await putOrder(req({ categoryId: "c1", productIds: ["a"] }));
    expect(res.status).toBe(403);
    expect(saveShopOrder).not.toHaveBeenCalled();
  });

  it("turns Onwei loves on, and 404s an unknown product", async () => {
    setOnweiLoves.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const ctx = { params: Promise.resolve({ id: "p1" }) };
    expect((await putLoves(req({ on: true }), ctx as never)).status).toBe(200);
    expect(setOnweiLoves).toHaveBeenCalledWith("p1", true, {
      staffUserId: "staff-1",
    });
    expect((await putLoves(req({ on: true }), ctx as never)).status).toBe(404);
  });

  it("saves the pill words, and refuses empty ones", async () => {
    expect(
      (await patchLabel(req({ label: " Our pick " }, "PATCH"))).status,
    ).toBe(200);
    expect(updateSiteSetting).toHaveBeenCalledWith(
      { pickBadgeLabel: "Our pick" },
      { staffUserId: "staff-1" },
    );
    expect((await patchLabel(req({ label: "  " }, "PATCH"))).status).toBe(400);
  });
});
