// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateStoreSettings = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  updateStoreSettings: (...args: unknown[]) => updateStoreSettings(...args),
}));
vi.mock("../../_lib/requireStaffSession", () => ({
  requireStaffSession: async () => ({
    ok: true,
    context: { staffUserId: "staff-1", permissions: ["settings:manage"] },
  }),
}));
vi.mock("../../_lib/triggerCatalogRevalidate", () => ({
  triggerCatalogRevalidate: vi.fn(),
}));

import { PATCH } from "./route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/settings/cod", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  );
}

const off = {
  codEnabled: false,
  codFee: 49,
  codMinOrder: null,
  codMaxOrder: 5000,
};

describe("PATCH /api/settings/cod", () => {
  beforeEach(() => {
    updateStoreSettings.mockReset();
    updateStoreSettings.mockResolvedValue({});
  });

  it("switches cash on delivery off for the whole shop", async () => {
    const response = await patch(off);
    expect(response.status).toBe(200);
    expect(updateStoreSettings).toHaveBeenCalledWith(off, {
      staffUserId: "staff-1",
    });
  });

  it("refuses a smallest order above the largest", async () => {
    const response = await patch({
      ...off,
      codEnabled: true,
      codMinOrder: 6000,
    });
    expect(response.status).toBe(400);
    expect(updateStoreSettings).not.toHaveBeenCalled();
  });
});
