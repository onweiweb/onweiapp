import { describe, expect, it } from "vitest";
import {
  orderSourceGroup,
  orderSourceLabel,
  type OrderSourceFields,
} from "./orderSource";

const blank: OrderSourceFields = {
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  referrerHost: null,
  landingPage: null,
};
const o = (fields: Partial<OrderSourceFields>) => ({ ...blank, ...fields });

describe("order source", () => {
  it("reads Meta's own tags and paid traffic", () => {
    const ad = o({ utmSource: "ig", utmMedium: "paid" });
    expect(orderSourceGroup(ad)).toBe("instagram");
    expect(orderSourceLabel(ad)).toBe("Instagram ad");
    expect(orderSourceGroup(o({ utmSource: "fb" }))).toBe("facebook");
    expect(orderSourceLabel(o({ utmSource: "fb" }))).toBe("Facebook");
  });

  it("uses the link tag first, the sending site second", () => {
    expect(
      orderSourceGroup(
        o({ utmSource: "whatsapp", referrerHost: "google.com" }),
      ),
    ).toBe("whatsapp");
    expect(orderSourceGroup(o({ referrerHost: "www.google.co.in" }))).toBe(
      "google",
    );
    expect(orderSourceGroup(o({ referrerHost: "l.instagram.com" }))).toBe(
      "instagram",
    );
  });

  it("treats no source and our own site as direct", () => {
    expect(orderSourceGroup(blank)).toBe("direct");
    expect(orderSourceGroup(o({ referrerHost: "www.onwei.in" }))).toBe(
      "direct",
    );
    expect(orderSourceLabel(blank)).toBe("Direct or unknown");
  });

  it("puts anything else under Other, named as it was saved", () => {
    expect(orderSourceGroup(o({ utmSource: "newsletter" }))).toBe("other");
    expect(orderSourceGroup(o({ referrerHost: "bing.com" }))).toBe("other");
    expect(orderSourceLabel(o({ referrerHost: "bing.com" }))).toBe("bing.com");
  });
});
