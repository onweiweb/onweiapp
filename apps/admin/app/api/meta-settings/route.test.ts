// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveMetaSettings = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  saveMetaSettings: (...args: unknown[]) => saveMetaSettings(...args),
}));
vi.mock("../_lib/requireStaffSession", () => ({
  requireStaffSession: async () => ({
    ok: true,
    context: { staffUserId: "staff-1", permissions: ["settings:manage"] },
  }),
}));
vi.mock("../_lib/triggerCatalogRevalidate", () => ({
  triggerCatalogRevalidate: vi.fn(),
}));

import { PATCH } from "./route";

const patch = (body: unknown) =>
  PATCH(
    new Request("http://localhost/api/meta-settings", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  );

describe("PATCH /api/meta-settings", () => {
  beforeEach(() => saveMetaSettings.mockReset());

  it("saves the test code and takes the code out of a pasted meta tag", async () => {
    const response = await patch({
      testEventCode: "TEST48213",
      domainVerification:
        '<meta name="facebook-domain-verification" content="abc123def456ghi789" />',
    });
    expect(response.status).toBe(200);
    expect(saveMetaSettings).toHaveBeenCalledWith(
      { testEventCode: "TEST48213", domainVerification: "abc123def456ghi789" },
      "staff-1",
    );
  });

  it("clears a code saved empty", async () => {
    await patch({ testEventCode: "", domainVerification: "" });
    expect(saveMetaSettings).toHaveBeenCalledWith(
      { testEventCode: null, domainVerification: null },
      "staff-1",
    );
  });

  it("refuses something that isn't Meta's test code", async () => {
    const response = await patch({
      testEventCode: "hello",
      domainVerification: "",
    });
    expect(response.status).toBe(400);
    expect(saveMetaSettings).not.toHaveBeenCalled();
  });
});
