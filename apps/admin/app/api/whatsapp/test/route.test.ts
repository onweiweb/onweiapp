// @vitest-environment node
import {
  createStaffSessionToken,
  STAFF_SESSION_COOKIE_NAME,
} from "@onwei/auth";
import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.ADMIN_SESSION_JWT_SECRET ??= "test-admin-session-secret";

describe.skipIf(!process.env.DATABASE_URL)(
  "WhatsApp test send route",
  { timeout: 60000 },
  () => {
    const staffIds: string[] = [];
    let adminCookie: string;

    beforeAll(async () => {
      // No Gupshup connection, so nothing real is ever sent.
      vi.stubEnv("GUPSHUP_API_KEY", "");
      const adminEmail = `test-wa-send-${crypto.randomUUID()}@example.com`;
      process.env.SUPERADMIN_EMAIL = adminEmail;
      const staff = await prisma.staffUser.create({
        data: {
          email: adminEmail,
          passwordHash: "not-a-real-hash",
          name: "Test Staff",
        },
      });
      staffIds.push(staff.id);
      const token = await createStaffSessionToken(
        { staffUserId: staff.id },
        process.env.ADMIN_SESSION_JWT_SECRET!,
      );
      adminCookie = `${STAFF_SESSION_COOKIE_NAME}=${token}`;
    });

    afterAll(async () => {
      vi.unstubAllEnvs();
      await prisma.auditLog.deleteMany({
        where: { staffUserId: { in: staffIds } },
      });
      await prisma.staffUser.deleteMany({ where: { id: { in: staffIds } } });
    });

    async function send(purpose: string) {
      const { POST } = await import("./route");
      const response = await POST(
        new Request("http://localhost/api/whatsapp/test", {
          method: "POST",
          headers: { cookie: adminCookie, "Content-Type": "application/json" },
          body: JSON.stringify({ purpose, phone: "9876543210" }),
        }),
      );
      return {
        status: response.status,
        body: (await response.json()) as { error?: string },
      };
    }

    it("accepts order messages such as Pre-order confirmed", async () => {
      const result = await send("PREORDER_CONFIRMED");
      // It reaches the sender, which stops because Gupshup isn't connected.
      expect(result.body.error).toMatch(/WhatsApp isn't connected yet/);
    });

    it("refuses a message kind that doesn't exist", async () => {
      const result = await send("NOT_A_MESSAGE");
      expect(result.status).toBe(400);
      expect(result.body.error).not.toMatch(/WhatsApp isn't connected/);
    });
  },
);
