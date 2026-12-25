import { describe, expect, it } from "vitest";
import { orderLinkRescue } from "./orderLinkRescue";

describe("orderLinkRescue", () => {
  it("leaves a normal order link alone", () => {
    expect(orderLinkRescue("/account/orders/ONW1021")).toBeNull();
    expect(orderLinkRescue("/account/orders/ONW1021/")).toBeNull();
    expect(orderLinkRescue("/account/orders")).toBeNull();
    expect(orderLinkRescue("/account")).toBeNull();
    expect(orderLinkRescue("/collection/all")).toBeNull();
  });

  it("finds the order in a doubled WhatsApp link", () => {
    expect(
      orderLinkRescue(
        "/account/orders/https://www.onwei.in/account/orders/ONW1021",
      ),
    ).toBe("/account/orders/ONW1021");
    expect(
      orderLinkRescue(
        "/account/orders/https%3A%2F%2Fwww.onwei.in%2Faccount%2Forders%2FONW1021",
      ),
    ).toBe("/account/orders/ONW1021");
  });

  it("fixes a lower-case order number", () => {
    expect(orderLinkRescue("/account/orders/onw1021")).toBe(
      "/account/orders/ONW1021",
    );
  });

  it("sends anything else to My Account", () => {
    // An address-form code or a tracking link in the order blank.
    expect(orderLinkRescue("/account/orders/cm3x9k2.1798000000.Ab3dEf")).toBe(
      "/account",
    );
    expect(
      orderLinkRescue(
        "/account/orders/https://www.ithinklogistics.co.in/postship/tracking/123",
      ),
    ).toBe("/account");
    expect(orderLinkRescue("/account/orders/%E0%A4%A")).toBe("/account");
  });
});
