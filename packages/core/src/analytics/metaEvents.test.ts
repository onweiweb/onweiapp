import { describe, expect, it, vi } from "vitest";
import { sendMetaEvent } from "./metaEvents";

const env = {
  NEXT_PUBLIC_META_PIXEL_ID: "123",
  META_CAPI_ACCESS_TOKEN: "tok",
} as NodeJS.ProcessEnv;

const context = {
  fbp: "fb.1.1.2",
  fbc: null,
  userAgent: "UA",
  ip: "1.2.3.4",
  sourceUrl: "https://www.onwei.in/product/mat",
};

describe("sendMetaEvent", () => {
  it("sends nothing when the shopper declined ad cookies", async () => {
    const fetchMock = vi.fn();
    expect(
      await sendMetaEvent(
        { eventName: "AddToCart", eventId: "e1", context: null },
        { fetch: fetchMock, env, store: null },
      ),
    ).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the event with the browser's details and the shared id", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(
      await sendMetaEvent(
        {
          eventName: "AddToCart",
          eventId: "e1",
          context,
          user: { email: "a@b.co" },
          customData: { currency: "INR", value: 2500 },
        },
        { fetch: fetchMock, env, store: null },
      ),
    ).toBe(true);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const event = JSON.parse(init.body as string).data[0];
    expect(event.event_name).toBe("AddToCart");
    expect(event.event_id).toBe("e1");
    expect(event.action_source).toBe("website");
    expect(event.event_source_url).toBe(context.sourceUrl);
    expect(event.user_data.client_ip_address).toBe("1.2.3.4");
    expect(event.user_data.fbp).toBe("fb.1.1.2");
    expect(event.user_data.em[0]).toMatch(/^[a-f0-9]{64}$/);
    expect(event.custom_data).toEqual({ currency: "INR", value: 2500 });
  });

  it("marks later order steps as system generated", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendMetaEvent(
      {
        eventName: "OrderDelivered",
        eventId: "delivered-ONW1",
        context,
        actionSource: "system_generated",
      },
      { fetch: fetchMock, env, store: null },
    );
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(init.body as string).data[0].action_source).toBe(
      "system_generated",
    );
  });
});
