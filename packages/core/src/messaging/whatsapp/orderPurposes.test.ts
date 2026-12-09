import { describe, expect, it } from "vitest";
import { buildTemplateParams, WHATSAPP_PURPOSES } from "./purposes";
import { suggestTemplateValues } from "./gupshupTemplates";

const ORDER_PURPOSES = [
  "ORDER_CONFIRMED",
  "PREORDER_CONFIRMED",
  "ORDER_SHIPPED",
  "ORDER_OUT_FOR_DELIVERY",
  "ORDER_DELIVERED",
  "ORDER_CANCELLED",
  "ORDER_REFUNDED",
] as const;

describe("WhatsApp order updates", () => {
  it("are Utility messages that can fill the order number", () => {
    for (const purpose of ORDER_PURPOSES) {
      const info = WHATSAPP_PURPOSES[purpose];
      expect(info.category).toBe("Utility");
      expect(info.available).toContain("orderNumber");
      expect(info.respectsOptOut).toBe(true);
    }
  });

  it("fills a View order button link with the order number", () => {
    const values = suggestTemplateValues("ORDER_CONFIRMED", {
      bodyValues: 2,
      buttonValues: 1,
    });
    expect(values[values.length - 1]).toBe("orderNumber");
  });

  it("only shipping messages can use the tracking link", () => {
    expect(WHATSAPP_PURPOSES.ORDER_SHIPPED.available).toContain("trackingLink");
    expect(WHATSAPP_PURPOSES.ORDER_CONFIRMED.available).not.toContain(
      "trackingLink",
    );
    expect(WHATSAPP_PURPOSES.ORDER_REFUNDED.available).toContain(
      "refundAmount",
    );
  });

  it("sends nothing half-filled when a value is missing", () => {
    expect(
      buildTemplateParams(["firstName", "trackingLink"], { firstName: "Asha" }),
    ).toBeNull();
    expect(
      buildTemplateParams(["firstName", "orderNumber"], {
        firstName: "Asha",
        orderNumber: "ONW1002",
      }),
    ).toEqual(["Asha", "ONW1002"]);
  });
});
