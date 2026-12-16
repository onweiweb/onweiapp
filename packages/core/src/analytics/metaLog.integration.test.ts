import { prisma } from "@onwei/database";
import { afterAll, describe, expect, it } from "vitest";
import { resendMetaEvents } from "./metaLog";

const env = {
  NEXT_PUBLIC_META_PIXEL_ID: "123",
  META_CAPI_ACCESS_TOKEN: "tok",
} as NodeJS.ProcessEnv;
const tag = `itest-${Date.now()}`;

describe.skipIf(!process.env.DATABASE_URL)("resendMetaEvents", () => {
  afterAll(async () => {
    await prisma.metaEventLog.deleteMany({
      where: { eventId: { startsWith: tag } },
    });
  });

  it("resends due events, gives up on refusals and on old ones", async () => {
    const now = new Date();
    const due = new Date(now.getTime() - 60_000);
    await prisma.metaEventLog.createMany({
      data: [
        {
          eventName: "AddToCart",
          eventId: `${tag}-ok`,
          status: "RETRYING",
          payload: { data: [{ event_name: "AddToCart" }] },
          nextAttemptAt: due,
        },
        {
          eventName: "AddToCart",
          eventId: `${tag}-old`,
          status: "RETRYING",
          payload: { data: [] },
          nextAttemptAt: due,
          createdAt: new Date(now.getTime() - 7 * 86_400_000),
        },
        {
          eventName: "AddToCart",
          eventId: `${tag}-later`,
          status: "RETRYING",
          payload: { data: [] },
          nextAttemptAt: new Date(now.getTime() + 3_600_000),
        },
      ],
    });
    const fetchMock = async () => new Response("{}", { status: 200 });
    await resendMetaEvents(now, { fetch: fetchMock as typeof fetch, env });
    const rows = await prisma.metaEventLog.findMany({
      where: { eventId: { startsWith: tag } },
      select: { eventId: true, status: true },
    });
    const statusOf = (suffix: string) =>
      rows.find((r) => r.eventId === `${tag}-${suffix}`)?.status;
    expect(statusOf("ok")).toBe("SENT");
    expect(statusOf("old")).toBe("FAILED");
    expect(statusOf("later")).toBe("RETRYING");
  });
});
