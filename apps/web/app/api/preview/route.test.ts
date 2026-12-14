// @vitest-environment node
import { createPreviewToken } from "@onwei/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const draft = vi.hoisted(() => ({ enable: vi.fn(), disable: vi.fn() }));
vi.mock("next/headers", () => ({
  draftMode: async () => ({ isEnabled: false, ...draft }),
}));

process.env.REVALIDATE_SECRET = "test-revalidate-secret";

describe("GET /api/preview", () => {
  beforeEach(() => {
    draft.enable.mockClear();
  });

  async function open(token: string) {
    const { GET } = await import("./route");
    return GET(
      new Request(
        `http://localhost/api/preview?token=${encodeURIComponent(token)}`,
      ),
    );
  }

  it("turns preview on and goes to the page for a good link", async () => {
    const response = await open(
      createPreviewToken("/about", "test-revalidate-secret"),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/about");
    expect(draft.enable).toHaveBeenCalledTimes(1);
  });

  it("refuses a forged or expired link and leaves preview off", async () => {
    expect((await open(createPreviewToken("/", "wrong"))).status).toBe(403);
    const old = createPreviewToken(
      "/",
      "test-revalidate-secret",
      Date.now() - 60 * 60_000,
    );
    const expired = await open(old);
    expect(expired.status).toBe(403);
    expect(await expired.text()).toContain("run out");
    expect(draft.enable).not.toHaveBeenCalled();
  });
});
