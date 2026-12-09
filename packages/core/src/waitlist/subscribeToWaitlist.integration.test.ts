import { randomUUID } from "node:crypto";
import { prisma } from "@onwei/database";
import type { SiteMode } from "@onwei/database";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { subscribeToWaitlist } from "./subscribeToWaitlist";
import { clearSiteSettingCache } from "../settings/siteSetting";
import { getInsiderJoinMode } from "../insiders/applications";

describe.skipIf(!process.env.DATABASE_URL)(
  "subscribeToWaitlist (integration)",
  { timeout: 120000 },
  () => {
    const createdEmails: string[] = [];
    let previousSiteMode: SiteMode;

    // The open form only works outside pre-order mode, with Insiders open.
    beforeAll(async () => {
      const row = await prisma.siteSetting.findUniqueOrThrow({
        where: { id: "singleton" },
      });
      previousSiteMode = row.siteMode;
      await prisma.siteSetting.update({
        where: { id: "singleton" },
        data: { siteMode: "LIVE" },
      });
      clearSiteSettingCache();
      if ((await getInsiderJoinMode()) !== "OPEN")
        throw new Error("Dev Insiders join mode must be Open for this test.");
    }, 120000);

    afterAll(async () => {
      await prisma.siteSetting.update({
        where: { id: "singleton" },
        data: { siteMode: previousSiteMode },
      });
      clearSiteSettingCache();
    }, 120000);

    afterEach(async () => {
      await prisma.waitlistEntry.deleteMany({
        where: { email: { in: createdEmails } },
      });
      createdEmails.length = 0;
    });

    function randomIndianMobile() {
      const suffix = Math.floor(100000000 + Math.random() * 900000000);
      return `9${suffix}`;
    }

    function fixture(
      overrides: Partial<Parameters<typeof subscribeToWaitlist>[0]> = {},
    ) {
      const email = `test-waitlist-${randomUUID()}@example.com`;
      createdEmails.push(email);
      return {
        fullName: "Test User",
        email,
        phone: randomIndianMobile(),
        consentVersion: "2026-09-01",
        ...overrides,
      };
    }

    it("creates a new entry for a new email + phone", async () => {
      const input = fixture();

      const result = await subscribeToWaitlist(input);

      expect(result).toMatchObject({ ok: true, alreadyJoined: false });
      const row = await prisma.waitlistEntry.findUnique({
        where: { email: input.email },
      });
      expect(row).not.toBeNull();
      expect(row?.phone).toBe(`+91${input.phone}`);
      // Every new Insider gets a code at signup.
      expect(row?.insiderCode).toMatch(/^WEI\d{4}$/);
    });

    it("rejects an invalid name", async () => {
      const result = await subscribeToWaitlist(fixture({ fullName: "A" }));
      expect(result).toEqual({ ok: false, reason: "INVALID_NAME" });
    });

    it("rejects an invalid email", async () => {
      const result = await subscribeToWaitlist(
        fixture({ email: "not-an-email" }),
      );
      expect(result).toEqual({ ok: false, reason: "INVALID_EMAIL" });
    });

    it("rejects an invalid phone number", async () => {
      const result = await subscribeToWaitlist(fixture({ phone: "123" }));
      expect(result).toEqual({ ok: false, reason: "INVALID_PHONE" });
    });

    it("reports alreadyJoined for the identical email+phone pair", async () => {
      const input = fixture();
      await subscribeToWaitlist(input);

      const result = await subscribeToWaitlist(input);

      expect(result).toEqual({ ok: true, alreadyJoined: true });
      const rows = await prisma.waitlistEntry.findMany({
        where: { email: input.email },
      });
      expect(rows).toHaveLength(1);
    });

    async function seedApplication(status: "APPLIED" | "REJECTED") {
      const input = fixture();
      const row = await prisma.waitlistEntry.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          phone: `+91${input.phone}`,
          consentVersion: input.consentVersion,
          status,
        },
      });
      return { input, row };
    }

    it("lets in someone whose application is waiting, as a new member", async () => {
      const { input, row } = await seedApplication("APPLIED");

      const result = await subscribeToWaitlist(input);

      expect(result).toMatchObject({
        ok: true,
        alreadyJoined: false,
        entryId: row.id,
      });
      const after = await prisma.waitlistEntry.findUnique({
        where: { id: row.id },
      });
      expect(after?.status).toBe("APPROVED");
      expect(after?.insiderCode).toMatch(/^WEI\d{4}$/);
      const audit = await prisma.auditLog.findMany({
        where: { entityId: row.id },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({
        actorType: "SYSTEM",
        action: "insider.application.open_form_join",
      });
      await prisma.auditLog.deleteMany({ where: { entityId: row.id } });
    });

    it("keeps a rejected applicant rejected", async () => {
      const { input, row } = await seedApplication("REJECTED");

      const result = await subscribeToWaitlist(input);

      expect(result).toEqual({ ok: true, alreadyJoined: true });
      const after = await prisma.waitlistEntry.findUnique({
        where: { id: row.id },
      });
      expect(after?.status).toBe("REJECTED");
    });

    it("rejects a phone already used by a different email", async () => {
      const first = fixture();
      await subscribeToWaitlist(first);
      const second = fixture({ phone: first.phone });

      const result = await subscribeToWaitlist(second);

      expect(result).toEqual({ ok: false, reason: "DUPLICATE_PHONE" });
    });

    it("rejects an email already used by a different phone", async () => {
      const first = fixture();
      await subscribeToWaitlist(first);
      const second = fixture({ email: first.email });
      createdEmails.push(first.email);

      const result = await subscribeToWaitlist(second);

      expect(result).toEqual({ ok: false, reason: "DUPLICATE_EMAIL" });
    });

    it("clamps an out-of-range movementFlex instead of rejecting the signup", async () => {
      const input = fixture({ movementFlex: 500 });

      const result = await subscribeToWaitlist(input);

      expect(result).toMatchObject({ ok: true, alreadyJoined: false });
      const row = await prisma.waitlistEntry.findUnique({
        where: { email: input.email },
      });
      expect(row?.movementFlex).toBe(100);
    });
  },
);
