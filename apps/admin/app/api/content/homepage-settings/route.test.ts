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

const triggerCatalogRevalidate = vi.fn();
vi.mock("../../_lib/triggerCatalogRevalidate", () => ({
  triggerCatalogRevalidate: (...args: unknown[]) =>
    triggerCatalogRevalidate(...args),
}));

import { PATCH } from "./route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/content/homepage-settings", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  );
}

describe("PATCH /api/content/homepage-settings", () => {
  beforeEach(() => {
    permissions = ["content:manage"];
    updateSiteSetting.mockReset();
    updateSiteSetting.mockResolvedValue({});
    triggerCatalogRevalidate.mockReset();
  });

  it("saves the movers number and both videos with content:manage", async () => {
    const response = await patch({
      moversCount: 1200,
      homeVideoDesktopUrl: "https://youtu.be/mitMuZLbxq4?si=abc",
      homeVideoMobileUrl: "https://youtube.com/shorts/m_vBNC1wYHA?si=def",
    });
    expect(response.status).toBe(200);
    expect(updateSiteSetting).toHaveBeenCalledWith(
      {
        moversCount: 1200,
        homeVideoDesktopUrl: "https://youtu.be/mitMuZLbxq4?si=abc",
        homeVideoMobileUrl: "https://youtube.com/shorts/m_vBNC1wYHA?si=def",
      },
      { staffUserId: "staff-1" },
    );
    expect(triggerCatalogRevalidate).toHaveBeenCalledWith("site-setting");
  });

  it("saves the trust strip, dropping empty points", async () => {
    const response = await patch({
      trustHeading: " We did it the long wei ",
      trustPoints: ["25+ builds tested", " ", "100+ mat trials"],
    });
    expect(response.status).toBe(200);
    expect(updateSiteSetting).toHaveBeenCalledWith(
      {
        trustHeading: "We did it the long wei",
        trustPoints: ["25+ builds tested", "100+ mat trials"],
      },
      { staffUserId: "staff-1" },
    );
  });

  it("refuses more than 8 trust points", async () => {
    const response = await patch({
      trustPoints: Array.from({ length: 9 }, (_, i) => `Point ${i}`),
    });
    expect(response.status).toBe(400);
    expect(updateSiteSetting).not.toHaveBeenCalled();
  });

  it("refuses staff without content:manage", async () => {
    permissions = ["settings:manage"];
    const response = await patch({ moversCount: 5 });
    expect(response.status).toBe(403);
    expect(updateSiteSetting).not.toHaveBeenCalled();
  });

  it("refuses a link that isn't a YouTube video", async () => {
    const response = await patch({
      homeVideoDesktopUrl: "https://vimeo.com/123",
    });
    expect(response.status).toBe(400);
    expect(updateSiteSetting).not.toHaveBeenCalled();
  });

  it("saves the Shop all videos", async () => {
    const response = await patch({
      collectionVideoDesktopUrl: "https://youtu.be/mitMuZLbxq4",
      collectionVideoMobileUrl: "",
    });
    expect(response.status).toBe(200);
    expect(updateSiteSetting).toHaveBeenCalledWith(
      {
        collectionVideoDesktopUrl: "https://youtu.be/mitMuZLbxq4",
        collectionVideoMobileUrl: null,
      },
      expect.anything(),
    );
  });

  it("only touches homepage fields", async () => {
    const response = await patch({ siteMode: "LIVE", moversCount: null });
    expect(response.status).toBe(200);
    expect(updateSiteSetting).toHaveBeenCalledWith(
      { moversCount: null },
      expect.anything(),
    );
  });
});
