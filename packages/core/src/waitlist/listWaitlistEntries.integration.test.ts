import { randomUUID } from "node:crypto";
import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  exportWaitlistEntriesToCsv,
  listWaitlistEntries,
} from "./listWaitlistEntries";

describe.skipIf(!process.env.DATABASE_URL)(
  "Insiders > Members filters (integration)",
  { timeout: 120000 },
  () => {
    // A tag only these rows share, so other dev data never matches.
    const tag = `filtertest${randomUUID().slice(0, 8)}`;
    const ids: string[] = [];

    function phone() {
      return `+919${Math.floor(100000000 + Math.random() * 900000000)}`;
    }

    beforeAll(async () => {
      const base = { consentVersion: "test", utmCampaign: tag };
      const rows = await Promise.all([
        prisma.waitlistEntry.create({
          data: {
            ...base,
            fullName: "Low Mover",
            email: `${tag}-low@example.com`,
            phone: phone(),
            movementFlex: 10,
            utmSource: tag,
            submittedAt: new Date("2026-11-01T06:00:00Z"),
          },
        }),
        prisma.waitlistEntry.create({
          data: {
            ...base,
            fullName: "High Mover",
            email: `${tag}-high@example.com`,
            phone: phone(),
            movementFlex: 90,
            submittedAt: new Date("2026-12-01T06:00:00Z"),
            unsubscribedAt: new Date(),
            activity: "Pilates",
            joinReasons: ["Events access", "First access to drops"],
            sessionPick: "6am",
            gearWish: "=a pocket for keys",
            reviewedAt: new Date("2026-12-02T06:00:00Z"),
          },
        }),
        prisma.waitlistEntry.create({
          data: {
            ...base,
            fullName: "Waiting Applicant",
            email: `${tag}-applied@example.com`,
            phone: phone(),
            movementFlex: 90,
            status: "APPLIED",
          },
        }),
      ]);
      ids.push(...rows.map((r) => r.id));
    });

    afterAll(async () => {
      await prisma.waitlistEntry.deleteMany({ where: { id: { in: ids } } });
    });

    async function names(filters: Parameters<typeof listWaitlistEntries>[0]) {
      const { entries } = await listWaitlistEntries({
        search: tag,
        pageSize: 200,
        ...filters,
      });
      return entries.map((e) => e.fullName).sort();
    }

    it("searches by email and never lists applicants", async () => {
      expect(await names({})).toEqual(["High Mover", "Low Mover"]);
    });

    it("filters by fitness level, link source, emails and join date", async () => {
      expect(await names({ fitness: "low" })).toEqual(["Low Mover"]);
      expect(await names({ fitness: "high" })).toEqual(["High Mover"]);
      expect(await names({ linkSource: tag })).toEqual(["Low Mover"]);
      expect(await names({ linkSource: "direct" })).toEqual(["High Mover"]);
      expect(await names({ emails: "off" })).toEqual(["High Mover"]);
      expect(await names({ from: "2026-11-15" })).toEqual(["High Mover"]);
      expect(await names({ to: "2026-11-01" })).toEqual(["Low Mover"]);
      expect(await names({ address: "yes" })).toEqual([]);
    });

    it("exports only the filtered rows", async () => {
      const csv = await exportWaitlistEntriesToCsv({
        search: tag,
        fitness: "high",
      });
      const lines = csv.split("\n");
      expect(lines).toHaveLength(2);
      expect(lines[1]).toContain("High Mover");
    });

    it("shows and exports the application answers", async () => {
      const { entries } = await listWaitlistEntries({
        search: tag,
        fitness: "high",
      });
      expect(entries[0]).toMatchObject({
        activity: "Pilates",
        joinReasons: ["Events access", "First access to drops"],
        sessionPick: "6am",
      });
      const [header, row] = (
        await exportWaitlistEntriesToCsv({ search: tag, fitness: "high" })
      ).split("\n");
      expect(header).toContain("Why they want to join");
      expect(row).toContain("Pilates,Events access; First access to drops,6am");
      // Typed by the public: never runs as a spreadsheet formula.
      expect(row).toContain("'=a pocket for keys");
    });
  },
);
