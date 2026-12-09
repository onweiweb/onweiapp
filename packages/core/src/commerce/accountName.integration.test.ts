import { prisma } from "@onwei/database";
import { afterAll, describe, expect, it } from "vitest";
import { getAccountSummary } from "./account";

// An Insider signs up with a name, then signs in with only an email or
// phone. The profile should pick the name up from the signup.
describe.skipIf(!process.env.DATABASE_URL)(
  "account name from signup (integration)",
  { timeout: 120000 },
  () => {
    const tag = `acct${Date.now()}`;
    const email = `${tag}@example.test`;
    // A reserved test range, never a real person's number.
    const phone = `+9199999${String(Date.now()).slice(-5)}`;
    const ids: { customer?: string; entry?: string } = {};

    afterAll(async () => {
      if (ids.customer)
        await prisma.customer.deleteMany({ where: { id: ids.customer } });
      if (ids.entry)
        await prisma.waitlistEntry.deleteMany({ where: { id: ids.entry } });
    });

    it("copies the signup name and shows the unverified email", async () => {
      const entry = await prisma.waitlistEntry.create({
        data: {
          fullName: "Asha  Rao",
          email,
          phone,
          consentVersion: "test",
          submittedAt: new Date("2001-01-01T00:00:00Z"),
        },
      });
      ids.entry = entry.id;
      const customer = await prisma.customer.create({
        data: { phone, phoneVerifiedAt: new Date() },
      });
      ids.customer = customer.id;

      const summary = await getAccountSummary(customer.id);
      expect(summary?.name).toBe("Asha Rao");
      expect(summary?.signup).toEqual({ email, phone });
      const saved = await prisma.customer.findUniqueOrThrow({
        where: { id: customer.id },
      });
      expect(saved.name).toBe("Asha Rao");
    });

    it("leaves a name the customer already set", async () => {
      await prisma.customer.update({
        where: { id: ids.customer! },
        data: { name: "Asha R" },
      });
      const summary = await getAccountSummary(ids.customer!);
      expect(summary?.name).toBe("Asha R");
    });
  },
);
