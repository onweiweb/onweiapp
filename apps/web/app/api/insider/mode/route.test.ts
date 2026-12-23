// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getEffectiveJoinMode = vi.fn();
const getSiteSetting = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  getEffectiveJoinMode: (...args: unknown[]) => getEffectiveJoinMode(...args),
  getSiteSetting: (...args: unknown[]) => getSiteSetting(...args),
}));

import { GET } from "./route";

describe("GET /api/insider/mode", () => {
  beforeEach(() => {
    getEffectiveJoinMode.mockReset();
    getSiteSetting.mockReset();
    getSiteSetting.mockResolvedValue({ instagramUrl: "https://ig.test/onwei" });
  });

  it("tells the pop-up joining is invite-only", async () => {
    getEffectiveJoinMode.mockResolvedValue("INVITE_OR_APPLY");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      inviteOnly: true,
      instagramUrl: "https://ig.test/onwei",
    });
  });

  it("tells the pop-up joining is open", async () => {
    getEffectiveJoinMode.mockResolvedValue("OPEN");
    const body = (await (await GET()).json()) as { inviteOnly: boolean };
    expect(body.inviteOnly).toBe(false);
  });

  it("answers 503 when the settings can't be read", async () => {
    getEffectiveJoinMode.mockRejectedValue(new Error("db down"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, reason: "UNAVAILABLE" });
  });
});
