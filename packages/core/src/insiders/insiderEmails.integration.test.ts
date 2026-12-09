import { randomUUID } from "node:crypto";
import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listInsiderEmailStatus } from "./insiderEmails";

describe.skipIf(!process.env.DATABASE_URL)(
  "Insiders > Email list (integration)",
  { timeout: 120000 },
  () => {
    const tag = `emailtab${randomUUID().slice(0, 8)}`;
    const ids: string[] = [];
    const phone = () =>
      `+919${Math.floor(100000000 + Math.random() * 900000000)}`;

    beforeAll(async () => {
      const rows = await Promise.all(
        (["APPROVED", "APPLIED", "REJECTED"] as const).map((status) =>
          prisma.waitlistEntry.create({
            data: {
              fullName: `${tag} ${status}`,
              email: `${tag}-${status.toLowerCase()}@example.com`,
              phone: phone(),
              consentVersion: "test",
              status,
            },
          }),
        ),
      );
      ids.push(...rows.map((r) => r.id));
    });

    afterAll(async () => {
      await prisma.waitlistEntry.deleteMany({ where: { id: { in: ids } } });
    });

    it("lists members only, never waiting or rejected applicants", async () => {
      for (const show of ["notSent", "all"] as const) {
        const { rows, total } = await listInsiderEmailStatus({
          page: 1,
          pageSize: 50,
          show,
          search: tag,
        });
        expect(rows.map((r) => r.fullName)).toEqual([`${tag} APPROVED`]);
        expect(total).toBe(1);
      }
    });
  },
);
