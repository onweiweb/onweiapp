import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  countSiteContentDrafts,
  discardSiteContentDrafts,
  getSiteContent,
  publishSiteContent,
  restoreSiteContentVersion,
  saveSiteContentDraft,
} from "./siteText";
import { visibleIds } from "./siteLayoutSlots";

// Works on the whole (shared) site text tables, so it keeps what was there
// before and puts it back afterwards.
describe.skipIf(!process.env.DATABASE_URL)(
  "site text draft, publish and restore (integration)",
  { timeout: 300000 },
  () => {
    let actor: { staffUserId: string };
    let savedText: Awaited<ReturnType<typeof prisma.siteText.findMany>>;
    let savedLayouts: Awaited<ReturnType<typeof prisma.siteLayout.findMany>>;
    const startedAt = new Date();

    beforeAll(async () => {
      const staff = await prisma.staffUser.findFirstOrThrow({
        select: { id: true },
      });
      actor = { staffUserId: staff.id };
      savedText = await prisma.siteText.findMany();
      savedLayouts = await prisma.siteLayout.findMany();
      await prisma.siteText.deleteMany();
      await prisma.siteLayout.deleteMany();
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
        where: {
          action: { in: ["siteText.publish", "siteText.restore"] },
          createdAt: { gte: startedAt },
        },
      });
    }, 300000);

    it("a draft changes nothing for shoppers until it is published", async () => {
      const saved = await saveSiteContentDraft(
        {
          text: { "nav.shopAll": "Everything", "nav.pilates": "Pilates" },
          layouts: {
            nav: [
              { id: "insiders" },
              { id: "shopAll" },
              { id: "pickleball" },
              { id: "pilates" },
              { id: "ourStory" },
            ],
          },
        },
        actor,
      );
      // "Pilates" is already what shows, so only two real changes.
      expect(saved).toEqual({ ok: true, changed: 2 });
      expect(await countSiteContentDrafts()).toBe(2);

      const live = await getSiteContent();
      expect(live.text["nav.shopAll"]).toBe("Shop All");
      expect(visibleIds(live.layouts.nav)[0]).toBe("shopAll");

      const preview = await getSiteContent({ draft: true });
      expect(preview.text["nav.shopAll"]).toBe("Everything");
      expect(visibleIds(preview.layouts.nav)[0]).toBe("insiders");
    });

    it("refuses a bad value and saves nothing from that request", async () => {
      const result = await saveSiteContentDraft(
        { text: { "nav.pickleball": "Paddles", "nav.pilates": "" } },
        actor,
      );
      expect(result.ok).toBe(false);
      const preview = await getSiteContent({ draft: true });
      expect(preview.text["nav.pickleball"]).toBe("Pickleball");
    });

    it("publishes drafts and records a version", async () => {
      const published = await publishSiteContent(actor, "Test publish");
      expect(published).toEqual({ ok: true, changed: 2 });
      expect(await countSiteContentDrafts()).toBe(0);
      const live = await getSiteContent();
      expect(live.text["nav.shopAll"]).toBe("Everything");
      expect(visibleIds(live.layouts.nav)[0]).toBe("insiders");
      // Nothing to publish the second time.
      expect(await publishSiteContent(actor)).toEqual({
        ok: true,
        changed: 0,
      });
    });

    it("discards drafts", async () => {
      await saveSiteContentDraft({ text: { "nav.insiders": "Club" } }, actor);
      expect(await countSiteContentDrafts()).toBe(1);
      await discardSiteContentDrafts(actor);
      expect(await countSiteContentDrafts()).toBe(0);
      expect((await getSiteContent()).text["nav.insiders"]).toBe("insiders");
    });

    it("goes back to an earlier version, and back to the original", async () => {
      const first = await prisma.siteContentVersion.findFirstOrThrow({
        where: { note: "Test publish" },
      });
      // Change again, publish, then restore the first version.
      await saveSiteContentDraft(
        { text: { "nav.shopAll": "All gear" } },
        actor,
      );
      await publishSiteContent(actor);
      expect((await getSiteContent()).text["nav.shopAll"]).toBe("All gear");

      await restoreSiteContentVersion(first.id, actor);
      const restored = await getSiteContent();
      expect(restored.text["nav.shopAll"]).toBe("Everything");
      expect(visibleIds(restored.layouts.nav)[0]).toBe("insiders");

      // Setting the original words back stores nothing at all.
      await saveSiteContentDraft(
        {
          text: { "nav.shopAll": "Shop All" },
          layouts: {
            nav: [
              { id: "shopAll" },
              { id: "pickleball" },
              { id: "pilates" },
              { id: "ourStory" },
              { id: "insiders" },
            ],
          },
        },
        actor,
      );
      await publishSiteContent(actor);
      expect(await prisma.siteText.count()).toBe(0);
      expect(await prisma.siteLayout.count()).toBe(0);
    });
  },
);
