// @vitest-environment node
import {
  createStaffSessionToken,
  STAFF_SESSION_COOKIE_NAME,
} from "@onwei/auth";
import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.ADMIN_SESSION_JWT_SECRET ??= "test-admin-session-secret";

// No real upload in tests: the file store hands back a fixed address.
vi.mock("../../../_lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../_lib/storage")>();
  return {
    ...actual,
    uploadPublicFile: vi.fn(async (key: string) => ({
      url: `https://test.public.blob.vercel-storage.com/${key}`,
    })),
  };
});
vi.mock("../../_lib/triggerCatalogRevalidate", () => ({
  triggerCatalogRevalidate: vi.fn(async () => undefined),
}));

const SLOT = "contact.photo";

describe.skipIf(!process.env.DATABASE_URL)(
  "site photo routes",
  { timeout: 120000 },
  () => {
    const staffIds: string[] = [];
    let plainCookie: string;
    let adminCookie: string;
    let before: Awaited<ReturnType<typeof prisma.sitePhoto.findUnique>>;

    async function makeStaff(email: string): Promise<string> {
      const staff = await prisma.staffUser.create({
        data: { email, passwordHash: "not-a-real-hash", name: "Test Staff" },
      });
      staffIds.push(staff.id);
      const token = await createStaffSessionToken(
        { staffUserId: staff.id },
        process.env.ADMIN_SESSION_JWT_SECRET!,
      );
      return `${STAFF_SESSION_COOKIE_NAME}=${token}`;
    }

    beforeAll(async () => {
      before = await prisma.sitePhoto.findUnique({ where: { slot: SLOT } });
      await prisma.sitePhoto.deleteMany({ where: { slot: SLOT } });
      plainCookie = await makeStaff(
        `test-photos-staff-${crypto.randomUUID()}@example.com`,
      );
      const adminEmail = `test-photos-admin-${crypto.randomUUID()}@example.com`;
      process.env.SUPERADMIN_EMAIL = adminEmail;
      adminCookie = await makeStaff(adminEmail);
    });

    afterAll(async () => {
      await prisma.sitePhoto.deleteMany({ where: { slot: SLOT } });
      if (before) await prisma.sitePhoto.create({ data: before });
      await prisma.auditLog.deleteMany({
        where: { staffUserId: { in: staffIds } },
      });
      await prisma.staffUser.deleteMany({ where: { id: { in: staffIds } } });
    });

    async function upload(
      cookie: string,
      slot: string,
      file: File,
      version = "main",
    ) {
      const { POST } = await import("./[slot]/upload/route");
      const form = new FormData();
      form.set("file", file);
      form.set("version", version);
      return POST(
        new Request(`http://localhost/api/content/site-photos/${slot}/upload`, {
          method: "POST",
          headers: { cookie },
          body: form,
        }),
        { params: Promise.resolve({ slot }) },
      );
    }

    async function patch(cookie: string, slot: string, body: unknown) {
      const { PATCH } = await import("./[slot]/route");
      return PATCH(
        new Request(`http://localhost/api/content/site-photos/${slot}`, {
          method: "PATCH",
          headers: { cookie, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ slot }) },
      );
    }

    async function reset(cookie: string, slot: string) {
      const { DELETE } = await import("./[slot]/route");
      return DELETE(
        new Request(`http://localhost/api/content/site-photos/${slot}`, {
          method: "DELETE",
          headers: { cookie },
        }),
        { params: Promise.resolve({ slot }) },
      );
    }

    const photo = () =>
      new File([new Uint8Array([255, 216, 255])], "new.jpg", {
        type: "image/jpeg",
      });

    it("refuses staff who can't manage website content", async () => {
      expect((await upload(plainCookie, SLOT, photo())).status).toBe(403);
      expect((await reset(plainCookie, SLOT)).status).toBe(403);
    });

    it("refuses files that aren't photos, unknown spots and phone photos where there are none", async () => {
      const text = new File(["hello"], "note.txt", { type: "text/plain" });
      expect((await upload(adminCookie, SLOT, text)).status).toBe(400);
      expect((await upload(adminCookie, "no.such.spot", photo())).status).toBe(
        404,
      );
      expect((await upload(adminCookie, SLOT, photo(), "phone")).status).toBe(
        400,
      );
      expect(
        await prisma.sitePhoto.findUnique({ where: { slot: SLOT } }),
      ).toBeNull();
    });

    it("replaces a photo, saves its description and focus, then goes back to the original", async () => {
      const uploaded = await upload(adminCookie, SLOT, photo());
      expect(uploaded.status).toBe(200);
      const row = await prisma.sitePhoto.findUniqueOrThrow({
        where: { slot: SLOT },
      });
      expect(row.imageUrl).toContain(`site-photos/${SLOT}/`);
      expect(row.focus).toBe("CENTER");

      const saved = await patch(adminCookie, SLOT, {
        altText: "A new mat photo",
        focus: "TOP",
      });
      expect(saved.status).toBe(200);
      const updated = await prisma.sitePhoto.findUniqueOrThrow({
        where: { slot: SLOT },
      });
      expect(updated).toMatchObject({
        altText: "A new mat photo",
        focus: "TOP",
        imageUrl: row.imageUrl,
      });

      expect((await reset(adminCookie, SLOT)).status).toBe(200);
      expect(
        await prisma.sitePhoto.findUnique({ where: { slot: SLOT } }),
      ).toBeNull();
    });

    it("won't save a description before a photo is uploaded", async () => {
      const response = await patch(adminCookie, SLOT, { altText: "x" });
      expect(response.status).toBe(400);
    });
  },
);
