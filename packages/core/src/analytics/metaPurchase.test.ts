import { describe, expect, it } from "vitest";
import { buildEventPayload } from "./metaConversions";
import { metaAdsFromRequest, purchaseEventId } from "./metaPurchase";
import { cleanOrderSource } from "../commerce/orders";

const request = (cookie: string) =>
  new Request("https://www.onwei.in/api/checkout/place", {
    method: "POST",
    headers: {
      cookie,
      "user-agent": "Test phone",
      referer: "https://www.onwei.in/checkout",
    },
  });

describe("metaAdsFromRequest", () => {
  it("keeps Meta's cookies and the browser details", () => {
    const context = metaAdsFromRequest(
      request("_fbp=fb.1.123; _fbc=fb.1.456.abc"),
      "1.2.3.4",
    );
    expect(context).toEqual({
      fbp: "fb.1.123",
      fbc: "fb.1.456.abc",
      userAgent: "Test phone",
      ip: "1.2.3.4",
      sourceUrl: "https://www.onwei.in/checkout",
    });
  });
  it("is null when the shopper declined ad cookies", () => {
    expect(
      metaAdsFromRequest(request("onwei_cookie_choice=denied; _fbp=x"), null),
    ).toBeNull();
  });
});

describe("Purchase payload", () => {
  it("hashes the contact details and carries the order value", () => {
    const payload = buildEventPayload("Purchase", {
      eventId: purchaseEventId("ONW1021"),
      email: " Parth@Example.com ",
      phone: "+91 98765 43210",
      customData: { currency: "INR", value: 9492 },
    }) as { data: Record<string, unknown>[] };
    const event = payload.data[0]!;
    expect(event.event_name).toBe("Purchase");
    expect(event.event_id).toBe("purchase-ONW1021");
    const user = event.user_data as Record<string, string[]>;
    expect(user.em![0]).toMatch(/^[a-f0-9]{64}$/);
    expect(user.ph![0]).toMatch(/^[a-f0-9]{64}$/);
    expect(event.custom_data).toEqual({ currency: "INR", value: 9492 });
  });
});

describe("cleanOrderSource", () => {
  it("trims, caps and drops empty values", () => {
    expect(
      cleanOrderSource({
        utmSource: " instagram ",
        utmMedium: "",
        landingPage: "/",
      }),
    ).toEqual({
      utmSource: "instagram",
      utmMedium: null,
      utmCampaign: null,
      utmContent: null,
      referrerHost: null,
      landingPage: "/",
    });
  });
});
