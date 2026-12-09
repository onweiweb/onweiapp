// @vitest-environment node
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const changeReviewMedia = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  changeReviewMedia: (...args: unknown[]) => changeReviewMedia(...args),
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

const uploadPublicFile = vi.fn();
vi.mock("../../../../_lib/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../_lib/storage")>()),
  uploadPublicFile: (...args: unknown[]) => uploadPublicFile(...args),
}));

vi.mock("../../../_lib/triggerCatalogRevalidate", () => ({
  triggerCatalogRevalidate: async () => undefined,
}));

import { DELETE, POST } from "./route";

const params = { params: Promise.resolve({ id: "rev-1" }) };

function post(file: File | null) {
  const form = new FormData();
  if (file) form.set("file", file);
  return POST(
    new Request("http://localhost/api/reviews/rev-1/media", {
      method: "POST",
      body: form,
    }),
    params,
  );
}

describe("/api/reviews/[id]/media", () => {
  beforeEach(() => {
    permissions = ["review:moderate"];
    changeReviewMedia.mockReset();
    uploadPublicFile.mockReset();
    uploadPublicFile.mockResolvedValue({ url: "https://blob.test/a.webp" });
    changeReviewMedia.mockResolvedValue({
      mediaUrls: ["https://blob.test/a.webp"],
    });
  });

  it("uploads a photo and adds it to the review", async () => {
    const response = await post(
      new File(["x"], "a.webp", { type: "image/webp" }),
    );
    expect(response.status).toBe(201);
    expect(changeReviewMedia).toHaveBeenCalledWith(
      "rev-1",
      { add: "https://blob.test/a.webp" },
      { staffUserId: "staff-1" },
    );
  });

  it("refuses a file that isn't a photo or video", async () => {
    const response = await post(
      new File(["x"], "a.pdf", { type: "application/pdf" }),
    );
    expect(response.status).toBe(400);
    expect(uploadPublicFile).not.toHaveBeenCalled();
  });

  it("explains when the review is full", async () => {
    changeReviewMedia.mockRejectedValue(new Error("too-many-media: 6"));
    const response = await post(
      new File(["x"], "a.mp4", { type: "video/mp4" }),
    );
    const body = (await response.json()) as { error: string };
    expect(response.status).toBe(400);
    expect(body.error).toMatch(/already has 6/);
  });

  it("removes one and refuses staff without review:moderate", async () => {
    const removed = await DELETE(
      new Request("http://localhost/api/reviews/rev-1/media", {
        method: "DELETE",
        body: JSON.stringify({ url: "https://blob.test/a.webp" }),
      }),
      params,
    );
    expect(removed.status).toBe(200);
    expect(changeReviewMedia).toHaveBeenCalledWith(
      "rev-1",
      { remove: "https://blob.test/a.webp" },
      { staffUserId: "staff-1" },
    );
    permissions = [];
    expect(
      (await post(new File(["x"], "a.webp", { type: "image/webp" }))).status,
    ).toBe(403);
  });
});
