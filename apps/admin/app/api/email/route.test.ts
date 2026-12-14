// @vitest-environment node
import {
  createStaffSessionToken,
  STAFF_SESSION_COOKIE_NAME,
} from "@onwei/auth";
import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.ADMIN_SESSION_JWT_SECRET ??= "test-admin-session-secret";
process.env.INSIDER_LINK_SECRET ??=
  "test-insider-link-secret-at-least-32-chars";
// Never a real email: without a Resend key the sender only logs.
delete process.env.RESEND_API_KEY;

const tag = crypto.randomUUID().slice(0, 8);
const email = `email-route-${tag}@example.test`;

describe.skipIf(!process.env.DATABASE_URL)(
  "Email send routes",
  { timeout: 60000 },
  () => {
    const staffIds: string[] = [];
    let entryId: string;
    let plainCookie: string;
    let adminCookie: string;

    async function makeStaff(address: string): Promise<string> {
      const staff = await prisma.staffUser.create({
        data: {
          email: address,
          passwordHash: "not-a-real-hash",
          name: "Test Staff",
        },
      });
      staffIds.push(staff.id);
      const token = await createStaffSessionToken(
        { staffUserId: staff.id },
        process.env.ADMIN_SESSION_JWT_SECRET!,
      );
      return `${STAFF_SESSION_COOKIE_NAME}=${token}`;
    }

    beforeAll(async () => {
      plainCookie = await makeStaff(`test-em-staff-${tag}@example.com`);
      const adminEmail = `test-em-admin-${tag}@example.com`;
      process.env.SUPERADMIN_EMAIL = adminEmail;
      adminCookie = await makeStaff(adminEmail);
      const row = await prisma.waitlistEntry.create({
        data: {
          fullName: "Route Test",
          email,
          phone: `+9196${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
          consentVersion: "test",
        },
      });
      entryId = row.id;
    });

    afterAll(async () => {
      const campaigns = await prisma.emailCampaign.findMany({
        where: { createdById: { in: staffIds } },
        select: { id: true },
      });
      await prisma.emailCampaign.deleteMany({
        where: { id: { in: campaigns.map((c) => c.id) } },
      });
      await prisma.waitlistEntry.delete({ where: { id: entryId } });
      await prisma.auditLog.deleteMany({
        where: { staffUserId: { in: staffIds } },
      });
      await prisma.staffUser.deleteMany({ where: { id: { in: staffIds } } });
    });

    function request(path: string, cookie: string, body: unknown) {
      return new Request(`http://localhost${path}`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    }

    const content = {
      subject: "Hi {{first_name}}",
      preheader: "",
      html: '<p>Hi {{first_name}}</p><a href="{{unsubscribe_url}}">Unsubscribe</a>',
      kind: "MARKETING",
    };
    const selection = { mode: "picked", keys: [email.toUpperCase()] };

    it("refuses staff who can't manage the newsletter", async () => {
      const { POST } = await import("./campaigns/route");
      const res = await POST(
        request("/api/email/campaigns", plainCookie, {
          ...content,
          selection,
        }),
      );
      expect(res.status).toBe(403);
    });

    it("checks an upload and refuses one with missing images", async () => {
      const { POST } = await import("./prepare/route");
      const res = await POST(
        request("/api/email/prepare", adminCookie, {
          html: '<p>Hi</p><img src="hero.jpg" alt="x"><script>x</script>',
          kind: "SERVICE",
        }),
      );
      const data = (await res.json()) as {
        ok: boolean;
        html: string;
        check: { problems: string[]; notes: string[] };
      };
      expect(data.ok).toBe(true);
      expect(data.html).not.toContain("script");
      expect(data.check.problems[0]).toContain("hero.jpg");

      const { POST: start } = await import("./campaigns/route");
      const refused = await start(
        request("/api/email/campaigns", adminCookie, {
          ...content,
          html: '<img src="hero.jpg">',
          selection,
        }),
      );
      expect(refused.status).toBe(400);
    });

    it("plans, starts and sends a batch, once", async () => {
      const plan = await (
        await import("./plan/route")
      ).POST(
        request("/api/email/plan", adminCookie, {
          selection,
          kind: "MARKETING",
          html: content.html,
          subject: content.subject,
        }),
      );
      expect(await plan.json()).toMatchObject({ ok: true, willGet: 1 });

      const started = await (
        await import("./campaigns/route")
      ).POST(
        request("/api/email/campaigns", adminCookie, { ...content, selection }),
      );
      expect(started.status).toBe(201);
      const { id, keys } = (await started.json()) as {
        id: string;
        keys: string[];
      };
      expect(keys).toEqual([email]);

      const { POST: send } = await import("./campaigns/[id]/send/route");
      const res = await send(
        request(`/api/email/campaigns/${id}/send`, adminCookie, { keys }),
        { params: Promise.resolve({ id }) },
      );
      expect(await res.json()).toEqual({
        ok: true,
        sent: 1,
        failed: 0,
        skipped: 0,
      });
      const again = await send(
        request(`/api/email/campaigns/${id}/send`, adminCookie, { keys }),
        { params: Promise.resolve({ id }) },
      );
      expect(await again.json()).toMatchObject({ sent: 0, skipped: 1 });

      const missing = await send(
        request("/api/email/campaigns/nope/send", adminCookie, { keys }),
        { params: Promise.resolve({ id: "nope" }) },
      );
      expect(missing.status).toBe(404);
    });
  },
);
