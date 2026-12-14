import { prisma } from "@onwei/database";
import type { BatchEmailSender, EmailSender } from "@onwei/emails";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createEmailCampaign,
  emailUnsubscribeLinks,
  planEmailCampaign,
  releaseFailedEmails,
  sendEmailCampaignBatch,
  unsubscribeEmailAddress,
} from "./campaign";

// Test people only (example.test), removed afterwards. Emails are recorded
// by a fake sender, nothing is sent.
const SECRET = "test-email-link-secret-0123456789abcdef0123";
const TAG = `em-${Date.now()}`;
const addr = (name: string) => `${TAG}-${name}@example.test`;

describe.skipIf(!process.env.DATABASE_URL)(
  "admin Email sending (integration)",
  () => {
    let actor: { staffUserId: string };
    const insiderIds: string[] = [];
    const subscriberIds: string[] = [];
    const campaignIds: string[] = [];
    const batches: { to: string; subject: string; html: string }[][] = [];
    let failNext = false;
    const sender: EmailSender & BatchEmailSender = {
      async send() {},
      async sendBatch(emails) {
        if (failNext) {
          failNext = false;
          throw new Error("Resend responded 500");
        }
        batches.push(
          emails.map(({ to, email }) => ({
            to,
            subject: email.subject,
            html: email.html,
          })),
        );
      },
    };
    const ctx = { siteUrl: "https://www.onwei.in", secret: SECRET, sender };

    beforeAll(async () => {
      actor = {
        staffUserId: (
          await prisma.staffUser.findFirstOrThrow({
            orderBy: { createdAt: "asc" },
          })
        ).id,
      };
      for (const [name, code] of [
        ["ana", "WEI9" + String(Date.now()).slice(-3)],
        ["ben", null],
      ] as const) {
        const row = await prisma.waitlistEntry.create({
          data: {
            fullName: `${name} Test`,
            email: addr(name),
            phone: `+9199${String(Date.now()).slice(-6)}${name === "ana" ? 1 : 2}`,
            consentVersion: "test",
            insiderCode: code,
          },
        });
        insiderIds.push(row.id);
      }
      const sub = await prisma.newsletterSubscriber.create({
        data: {
          email: addr("cat"),
          source: "test",
          consentVersion: "test",
          consentedAt: new Date(),
        },
      });
      subscriberIds.push(sub.id);
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: campaignIds } },
      });
      await prisma.emailCampaign.deleteMany({
        where: { id: { in: campaignIds } },
      });
      await prisma.emailSuppression.deleteMany({
        where: { email: { startsWith: TAG } },
      });
      await prisma.waitlistEntry.deleteMany({
        where: { id: { in: insiderIds } },
      });
      await prisma.newsletterSubscriber.deleteMany({
        where: { id: { in: subscriberIds } },
      });
    });

    const selection = {
      mode: "picked" as const,
      keys: [addr("ana"), addr("ben"), addr("cat").toUpperCase()],
    };

    it("plans, sends once per person, and skips anyone without a needed code", async () => {
      const html = "<p>Hi {{first_name}}, your code is {{insider_code}}</p>";
      const plan = await planEmailCampaign({
        selection,
        kind: "MARKETING",
        html,
        subject: "Hello",
      });
      expect(plan.matched).toBe(3);
      // ben has no code, cat is a subscriber without one.
      expect(plan.missingValue).toBe(2);
      expect(plan.keys).toEqual([addr("ana")]);

      const campaign = await createEmailCampaign(
        {
          subject: "Hello {{first_name}}",
          preheader: "",
          html,
          kind: "MARKETING",
          selection,
          plannedCount: plan.willGet,
        },
        actor,
      );
      campaignIds.push(campaign.id);
      const first = await sendEmailCampaignBatch(
        campaign.id,
        [...plan.keys, addr("ben")],
        ctx,
      );
      expect(first).toEqual({ sent: 1, failed: 0, skipped: 1 });
      expect(batches.at(-1)?.[0]?.subject).toBe("Hello ana");
      expect(batches.at(-1)?.[0]?.html).toContain("your code is WEI9");
      // A repeated batch (two tabs, a retry) sends nothing new.
      const again = await sendEmailCampaignBatch(campaign.id, plan.keys, ctx);
      expect(again).toEqual({ sent: 0, failed: 0, skipped: 1 });
    });

    it("marks a failed batch and lets it be sent again", async () => {
      const campaign = await createEmailCampaign(
        {
          subject: "News",
          preheader: "",
          html: "<p>News</p>",
          kind: "MARKETING",
          selection,
          plannedCount: 3,
        },
        actor,
      );
      campaignIds.push(campaign.id);
      failNext = true;
      const failed = await sendEmailCampaignBatch(
        campaign.id,
        selection.keys,
        ctx,
      );
      expect(failed).toEqual({ sent: 0, failed: 3, skipped: 0 });
      const retry = await releaseFailedEmails(campaign.id, actor);
      expect(retry.sort()).toEqual(
        [addr("ana"), addr("ben"), addr("cat")].sort(),
      );
      const second = await sendEmailCampaignBatch(campaign.id, retry, ctx);
      expect(second).toEqual({ sent: 3, failed: 0, skipped: 0 });
    });

    it("unsubscribes an address everywhere, offers only", async () => {
      const link = emailUnsubscribeLinks(addr("ana"), ctx.siteUrl, SECRET);
      const token = decodeURIComponent(
        new URL(link.oneClickUnsubscribeUrl).searchParams.get("t")!,
      );
      expect(await unsubscribeEmailAddress("forged.1.x", SECRET)).toBe(
        "INVALID",
      );
      expect(await unsubscribeEmailAddress(token, SECRET)).toBe("DONE");
      const entry = await prisma.waitlistEntry.findUniqueOrThrow({
        where: { id: insiderIds[0] },
      });
      expect(entry.unsubscribedAt).not.toBeNull();

      const offers = await planEmailCampaign({
        selection,
        kind: "MARKETING",
        html: "<p>Hi</p>",
        subject: "x",
      });
      expect(offers.keys).not.toContain(addr("ana"));
      expect(offers.unsubscribed).toBe(1);
      const service = await planEmailCampaign({
        selection,
        kind: "SERVICE",
        html: "<p>Hi</p>",
        subject: "x",
      });
      expect(service.keys).toContain(addr("ana"));
      // A subscriber alone hasn't bought: no service emails.
      expect(service.keys).not.toContain(addr("cat"));
    });
  },
);
