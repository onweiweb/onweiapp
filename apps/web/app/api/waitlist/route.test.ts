// @vitest-environment node
import { prisma } from "@onwei/database";
import { afterEach, describe, expect, it, vi } from "vitest";

const sendMetaLead = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@onwei/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@onwei/core")>()),
  sendMetaLead,
}));

describe.skipIf(!process.env.DATABASE_URL)(
  "POST /api/waitlist",
  { timeout: 120000 },
  () => {
    const createdEmails: string[] = [];

    afterEach(async () => {
      await prisma.waitlistEntry.deleteMany({
        where: { email: { in: createdEmails } },
      });
      createdEmails.length = 0;
      sendMetaLead.mockClear();
    });

    function fixtureBody(overrides: Record<string, unknown> = {}) {
      const email = `test-route-waitlist-${crypto.randomUUID()}@example.com`;
      createdEmails.push(email);
      const suffix = Math.floor(100000000 + Math.random() * 900000000);
      return {
        fullName: "Test User",
        email,
        phone: `9${suffix}`,
        consent: true,
        ...overrides,
      };
    }

    it("returns 400 CONSENT_REQUIRED and stores nothing without consent", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({ consent: undefined });

      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
      const json = (await response.json()) as { reason: string };

      expect(response.status).toBe(400);
      expect(json.reason).toBe("CONSENT_REQUIRED");
      expect(
        await prisma.waitlistEntry.findUnique({ where: { email: body.email } }),
      ).toBeNull();
    });

    it("records the /insiders page as the source and its consent wording", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({ source: "insiders_page" });
      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
      expect(response.status).toBe(200);
      const row = await prisma.waitlistEntry.findUniqueOrThrow({
        where: { email: body.email },
      });
      expect(row.source).toBe("insiders_page");
      expect(row.consentVersion).toMatch(/^insiders-v1:/);
    });

    it("returns 200 and creates a row on the happy path", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody();

      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
      const data = (await response.json()) as {
        ok: boolean;
        alreadyJoined: boolean;
      };

      expect(response.status).toBe(200);
      expect(data.ok).toBe(true);
      expect(data.alreadyJoined).toBe(false);

      const row = await prisma.waitlistEntry.findUnique({
        where: { email: body.email },
      });
      expect(row).not.toBeNull();
    });

    it("returns 400 for an invalid phone number", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({ phone: "123" });

      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
      const data = (await response.json()) as { ok: boolean; reason: string };

      expect(response.status).toBe(400);
      expect(data.ok).toBe(false);
      expect(data.reason).toBe("INVALID_PHONE");
    });

    it("pretends success without creating a row when the honeypot is filled", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({ owhp: "Definitely a bot" });

      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
      const data = (await response.json()) as { ok: boolean };

      expect(response.status).toBe(200);
      expect(data.ok).toBe(true);
      const row = await prisma.waitlistEntry.findUnique({
        where: { email: body.email as string },
      });
      expect(row).toBeNull();
    });

    it("still saves a real signup when autofill sends a company name", async () => {
      // Chrome autofill used to fill the old hidden "company" field, which
      // threw away real people as bots.
      const { POST } = await import("./route");
      const body = fixtureBody({ company: "Acme Pvt Ltd" });

      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );

      expect(response.status).toBe(200);
      const row = await prisma.waitlistEntry.findUnique({
        where: { email: body.email as string },
      });
      expect(row).not.toBeNull();
    });

    it("stores cleaned UTM values, referrer and geo headers", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({
        attribution: {
          utmSource: "Instagram",
          utmMedium: "Story",
          utmCampaign: "Launch Week",
          referrerHost: "https://l.instagram.com/x",
        },
      });

      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          headers: {
            "x-vercel-ip-country": "IN",
            "x-vercel-ip-city": "Hyderabad",
          },
          body: JSON.stringify(body),
        }),
      );
      expect(response.status).toBe(200);

      const row = await prisma.waitlistEntry.findUnique({
        where: { email: body.email },
      });
      expect(row).toMatchObject({
        utmSource: "instagram",
        utmMedium: "story",
        utmCampaign: "launch-week",
        referrerHost: "l.instagram.com",
        country: "IN",
        city: "Hyderabad",
      });
    });

    it("still signs up when attribution is junk or missing", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({ attribution: "not an object" });

      const response = await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
      expect(response.status).toBe(200);
      const row = await prisma.waitlistEntry.findUnique({
        where: { email: body.email },
      });
      expect(row?.utmSource).toBeNull();
      expect(row?.country).toBeNull();
    });
    it("tells Meta about a new signup once, with the browser's event id", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({ eventId: "evt-1" });
      const post = () =>
        POST(
          new Request("http://localhost/api/waitlist", {
            method: "POST",
            headers: { cookie: "_fbp=fb.1.2.3", "user-agent": "UA" },
            body: JSON.stringify(body),
          }),
        );
      expect((await post()).status).toBe(200);
      expect(sendMetaLead).toHaveBeenCalledTimes(1);
      expect(sendMetaLead).toHaveBeenCalledWith(
        expect.objectContaining({
          eventId: "evt-1",
          email: body.email,
          fbp: "fb.1.2.3",
          userAgent: "UA",
        }),
      );
      // Signing up again is not a new lead.
      expect((await post()).status).toBe(200);
      expect(sendMetaLead).toHaveBeenCalledTimes(1);
    });

    it("tells Meta nothing for the honeypot", async () => {
      const { POST } = await import("./route");
      const body = fixtureBody({ eventId: "evt-2", owhp: "Bot Inc" });
      await POST(
        new Request("http://localhost/api/waitlist", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
      expect(sendMetaLead).not.toHaveBeenCalled();
    });
  },
);
