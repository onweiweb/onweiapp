// @vitest-environment node
import { describe, expect, it } from "vitest";
import { POST } from "./route";

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/meta/event", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        referer: "http://localhost/search?q=mat",
      },
      body: JSON.stringify(body),
    }),
  );

describe("POST /api/meta/event", () => {
  it("takes a search with its shared event id", async () => {
    const response = await post({
      event: "Search",
      eventId: crypto.randomUUID(),
      query: "mat",
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { ok: boolean }).ok).toBe(true);
  });

  it("refuses any other event name", async () => {
    const response = await post({
      event: "Purchase",
      eventId: crypto.randomUUID(),
    });
    expect(response.status).toBe(400);
  });

  it("refuses an event without a usable id", async () => {
    const response = await post({
      event: "Search",
      eventId: "<bad>",
      query: "mat",
    });
    expect(response.status).toBe(400);
  });

  it("refuses start checkout with no bag", async () => {
    const response = await post({
      event: "InitiateCheckout",
      eventId: crypto.randomUUID(),
    });
    expect(response.status).toBe(400);
    expect(((await response.json()) as { reason: string }).reason).toBe(
      "EMPTY_CART",
    );
  });
});
