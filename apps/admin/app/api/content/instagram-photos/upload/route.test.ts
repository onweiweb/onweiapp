// @vitest-environment node
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createInstagramPhoto = vi.fn();
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  createInstagramPhoto: (...args: unknown[]) => createInstagramPhoto(...args),
}));
vi.mock("@onwei/database", () => ({
  prisma: {
    instagramPhoto: { findFirst: async () => ({ sortOrder: 4 }) },
  },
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

import { POST } from "./route";

function post(file: File | null, altText = "") {
  const form = new FormData();
  if (file) form.set("file", file);
  form.set("altText", altText);
  return POST(
    new Request("http://localhost/api/content/instagram-photos/upload", {
      method: "POST",
      body: form,
    }),
  );
}

describe("POST /api/content/instagram-photos/upload", () => {
  beforeEach(() => {
    permissions = ["content:manage"];
    createInstagramPhoto.mockReset();
    createInstagramPhoto.mockResolvedValue({ id: "p1" });
    uploadPublicFile.mockReset();
    uploadPublicFile.mockResolvedValue({ url: "https://blob.test/i.webp" });
  });

  it("uploads a photo and adds it at the end of the strip", async () => {
    const response = await post(
      new File(["x"], "a.webp", { type: "image/webp" }),
      "Two players",
    );
    expect(response.status).toBe(201);
    expect(createInstagramPhoto).toHaveBeenCalledWith(
      {
        imageUrl: "https://blob.test/i.webp",
        altText: "Two players",
        sortOrder: 5,
      },
      { staffUserId: "staff-1" },
    );
  });

  it("refuses a file that isn't a photo, and staff without content access", async () => {
    expect(
      (await post(new File(["x"], "a.pdf", { type: "application/pdf" })))
        .status,
    ).toBe(400);
    permissions = [];
    expect(
      (await post(new File(["x"], "a.webp", { type: "image/webp" }))).status,
    ).toBe(403);
    expect(createInstagramPhoto).not.toHaveBeenCalled();
  });
});
