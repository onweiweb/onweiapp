// @vitest-environment node
import {
  createStaffSessionToken,
  STAFF_SESSION_COOKIE_NAME,
} from "@onwei/auth";
import { verifyPreviewToken } from "@onwei/core";
import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.ADMIN_SESSION_JWT_SECRET ??= "test-admin-session-secret";
process.env.WEB_APP_URL = "https://web.example";
process.env.REVALIDATE_SECRET = "test-revalidate-secret";

const revalidate = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../../_lib/triggerCatalogRevalidate", () => ({
  triggerCatalogRevalidate: revalidate,
}));

// The site text tables are shared, so what was there is kept and put back.
describe.skipIf(!process.env.DATABASE_URL)(
  "site text routes",
  { timeout: 300000 },
  () => {
    const staffIds: string[] = [];
    let plainCookie: string;
    let adminCookie: string;
    let savedText: Awaited<ReturnType<typeof prisma.siteText.findMany>>;
    let savedLayouts: Awaited<ReturnType<typeof prisma.siteLayout.findMany>>;
    const startedAt = new Date();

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
      savedText = await prisma.siteText.findMany();
      savedLayouts = await prisma.siteLayout.findMany();
      await prisma.siteText.deleteMany();
      await prisma.siteLayout.deleteMany();
      plainCookie = await makeStaff(
        `test-text-staff-${crypto.randomUUID()}@example.com`,
      );
      const adminEmail = `test-text-admin-${crypto.randomUUID()}@example.com`;
      process.env.SUPERADMIN_EMAIL = adminEmail;
      adminCookie = await makeStaff(adminEmail);
    }, 300000);

    afterAll(async () => {
      await prisma.siteText.deleteMany();
      await prisma.siteLayout.deleteMany();
      for (const row of savedText) await prisma.siteText.create({ data: row });
      for (const row of savedLayouts) {
        await prisma.siteLayout.create({
          data: {
            page: row.page,
            sections: row.sections ?? undefined,
            draft: row.draft ?? undefined,
            updatedByStaffId: row.updatedByStaffId,
          },
        });
      }
      await prisma.siteContentVersion.deleteMany({
        where: { createdAt: { gte: startedAt } },
      });
      await prisma.auditLog.deleteMany({
        where: { staffUserId: { in: staffIds } },
      });
      await prisma.staffUser.deleteMany({ where: { id: { in: staffIds } } });
    }, 300000);

    function request(
      path: string,
      method: string,
      cookie: string,
      body?: unknown,
    ) {
      return new Request(`http://localhost/api/content/site-text${path}`, {
        method,
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
    }

    it("refuses staff who can't manage website content", async () => {
      const { PUT } = await import("./route");
      const { POST } = await import("./publish/route");
      expect(
        (await PUT(request("", "PUT", plainCookie, { text: {} }))).status,
      ).toBe(403);
      expect(
        (await POST(request("/publish", "POST", plainCookie))).status,
      ).toBe(403);
    });

    it("refuses words that are too long and saves nothing", async () => {
      const { PUT } = await import("./route");
      const response = await PUT(
        request("", "PUT", adminCookie, {
          text: { "nav.shopAll": "x".repeat(40) },
        }),
      );
      expect(response.status).toBe(400);
      const body = (await response.json()) as { error: string };
      expect(body.error).toContain("too long");
      expect(await prisma.siteText.count()).toBe(0);
    });

    it("saves a draft, publishes it and pings the storefront", async () => {
      const { PUT } = await import("./route");
      const { POST } = await import("./publish/route");
      const saved = await PUT(
        request("", "PUT", adminCookie, {
          text: { "nav.insiders": "club" },
          layouts: {
            nav: [
              { id: "insiders" },
              { id: "shopAll" },
              { id: "pickleball" },
              { id: "pilates" },
              { id: "ourStory" },
            ],
          },
        }),
      );
      expect(saved.status).toBe(200);
      expect(revalidate).not.toHaveBeenCalled();
      const row = await prisma.siteText.findUniqueOrThrow({
        where: { key: "nav.insiders" },
      });
      expect(row).toMatchObject({ value: null, draft: "club" });

      const published = await POST(request("/publish", "POST", adminCookie));
      expect(await published.json()).toEqual({ ok: true, changed: 2 });
      expect(revalidate).toHaveBeenCalledTimes(1);
      const live = await prisma.siteText.findUniqueOrThrow({
        where: { key: "nav.insiders" },
      });
      expect(live).toMatchObject({ value: "club", draft: null });
    });

    it("hands out a preview link for the storefront page only", async () => {
      const { POST } = await import("./preview/route");
      const ok = await POST(
        request("/preview", "POST", adminCookie, { path: "/" }),
      );
      const { url } = (await ok.json()) as { url: string };
      expect(url.startsWith("https://web.example/api/preview?token=")).toBe(
        true,
      );
      const token = new URL(url).searchParams.get("token")!;
      expect(verifyPreviewToken(token, "test-revalidate-secret")).toEqual({
        ok: true,
        path: "/",
      });
      const bad = await POST(
        request("/preview", "POST", adminCookie, {
          path: "https://evil.example",
        }),
      );
      expect(bad.status).toBe(400);
    });
  },
);
