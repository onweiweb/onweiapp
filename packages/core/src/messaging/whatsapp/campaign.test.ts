import { describe, expect, it } from "vitest";
import {
  campaignParams,
  checkCampaignFill,
  cleanFillText,
  fillTemplateText,
  sampleCampaignParams,
  suggestCampaignFill,
} from "./campaign";
import { selectionLabel } from "./campaignFill";
import {
  contactMatches,
  marketingAllowed,
  sendAllowed,
  type WhatsAppContact,
} from "./contacts";

const secret = "test-insider-link-secret-at-least-32-chars";
const member = {
  id: "entry1",
  fullName: "Priya Sharma",
  insiderCode: "WEI4821",
};
const context = { siteUrl: "https://www.onwei.in/", secret };

const approved = {
  status: "APPROVED",
  category: "UTILITY",
  header: "NONE" as const,
  bodyValues: 2,
  buttonValues: 1,
};

describe("Insiders WhatsApp send: blanks", () => {
  it("suggests name, code, then the button link", () => {
    expect(suggestCampaignFill({ bodyValues: 2, buttonValues: 1 })).toEqual([
      { kind: "firstName" },
      { kind: "insiderCode" },
      { kind: "addressToken" },
    ]);
    expect(suggestCampaignFill({ bodyValues: 4, buttonValues: 0 })[3]).toEqual({
      kind: "text",
      text: "",
    });
  });

  it("fills each member's own values in Gupshup order", () => {
    const params = campaignParams(
      [
        { kind: "firstName" },
        { kind: "insiderCode" },
        { kind: "addressLink" },
        { kind: "text", text: " Sat\n7 am " },
        { kind: "addressToken" },
      ],
      member,
      context,
    );
    expect(params?.slice(0, 2)).toEqual(["Priya", "WEI4821"]);
    expect(params?.[2]).toMatch(
      /^https:\/\/www\.onwei\.in\/insider\/address\?t=/,
    );
    expect(params?.[3]).toBe("Sat 7 am");
    expect(params?.[4]).toMatch(/^[\w-]+\.\d+\.[\w-]+$/);
  });

  it("sends nothing when a value is missing", () => {
    expect(
      campaignParams(
        [{ kind: "insiderCode" }],
        { ...member, insiderCode: null },
        context,
      ),
    ).toBeNull();
    expect(
      campaignParams([{ kind: "addressToken" }], member, {
        ...context,
        secret: undefined,
      }),
    ).toBeNull();
    expect(
      campaignParams([{ kind: "text", text: "  " }], member, context),
    ).toBeNull();
  });

  it("checks the template and blanks before sending", () => {
    const fill = suggestCampaignFill(approved);
    expect(checkCampaignFill(approved, fill, null)).toBeNull();
    expect(
      checkCampaignFill({ ...approved, status: "PENDING" }, fill, null),
    ).toMatch(/approved/);
    expect(
      checkCampaignFill(
        { ...approved, category: "AUTHENTICATION" },
        fill,
        null,
      ),
    ).toMatch(/utility and marketing/);
    expect(
      checkCampaignFill({ ...approved, header: "IMAGE" }, fill, null),
    ).toMatch(/image/);
    expect(checkCampaignFill(approved, fill.slice(1), null)).toMatch(
      /every blank/,
    );
    expect(
      checkCampaignFill(
        { ...approved, bodyValues: 1, buttonValues: 0 },
        [{ kind: "text", text: "" }],
        null,
      ),
    ).toMatch(/Type the text/);
  });

  it("previews with sample values", () => {
    const values = sampleCampaignParams([
      { kind: "firstName" },
      { kind: "text", text: "Sat" },
    ]);
    expect(fillTemplateText("Hi {{1}}, see you {{2}}. {{3}}", values)).toBe(
      "Hi Priya, see you Sat. {{3}}",
    );
    expect(cleanFillText("a\t\tb    c")).toBe("a b c");
  });
});

const day = (iso: string) => new Date(iso);
function contact(over: Partial<WhatsAppContact> = {}): WhatsAppContact {
  return {
    key: "+919812345678",
    name: "Priya Sharma",
    insider: null,
    customer: null,
    ...over,
  };
}
const insiderPart = {
  id: "w1",
  code: "WEI4821",
  joinedAt: day("2026-11-05T06:00:00Z"),
  addressShared: false,
  unsubscribed: false,
};
const customerPart = {
  id: "c1",
  joinedAt: day("2026-12-10T06:00:00Z"),
  orders: 0,
  preorders: 0,
  marketingConsent: false,
  latestOrder: null,
};

describe("WhatsApp send: who gets it", () => {
  it("filters Insiders, customers, buyers and addresses", () => {
    const insider = contact({ insider: insiderPart });
    const shopper = contact({ customer: { ...customerPart, orders: 2 } });
    const browser = contact({ customer: customerPart });
    const both = contact({ insider: insiderPart, customer: customerPart });
    const run = (group: Parameters<typeof contactMatches>[1]["group"]) =>
      [insider, shopper, browser, both].map((c) =>
        contactMatches(c, { group }),
      );
    expect(run("all")).toEqual([true, true, true, true]);
    expect(run("insiders")).toEqual([true, false, false, true]);
    expect(run("customers")).toEqual([false, true, true, false]);
    expect(run("bought")).toEqual([false, true, false, false]);
    expect(run("notBought")).toEqual([false, false, true, true]);
    expect(run("preorder")).toEqual([false, false, false, false]);
    expect(
      contactMatches(
        contact({ customer: { ...customerPart, orders: 1, preorders: 1 } }),
        { group: "preorder" },
      ),
    ).toBe(true);
    expect(run("noAddress")).toEqual([true, false, false, true]);
    expect(run("addressShared")).toEqual([false, false, false, false]);
  });

  it("filters by join date (India time) and by name, number or code", () => {
    const insider = contact({ insider: insiderPart });
    expect(contactMatches(insider, { group: "all", from: "2026-11-05" })).toBe(
      true,
    );
    expect(contactMatches(insider, { group: "all", from: "2026-11-06" })).toBe(
      false,
    );
    expect(contactMatches(insider, { group: "all", to: "2026-11-04" })).toBe(
      false,
    );
    expect(contactMatches(insider, { group: "all", q: "priya" })).toBe(true);
    expect(contactMatches(insider, { group: "all", q: "98123" })).toBe(true);
    expect(contactMatches(insider, { group: "all", q: "wei4821" })).toBe(true);
    expect(contactMatches(insider, { group: "all", q: "rahul" })).toBe(false);
  });

  it("sends marketing only to people who agreed", () => {
    expect(marketingAllowed(contact({ insider: insiderPart }))).toBe(true);
    expect(
      marketingAllowed(
        contact({ insider: { ...insiderPart, unsubscribed: true } }),
      ),
    ).toBe(false);
    expect(marketingAllowed(contact({ customer: customerPart }))).toBe(false);
    expect(
      marketingAllowed(
        contact({ customer: { ...customerPart, marketingConsent: true } }),
      ),
    ).toBe(true);
  });

  it("sends utility messages to Insiders and buyers only", () => {
    expect(sendAllowed(contact({ insider: insiderPart }), "UTILITY")).toBe(
      true,
    );
    expect(sendAllowed(contact({ customer: customerPart }), "UTILITY")).toBe(
      false,
    );
    expect(
      sendAllowed(
        contact({ customer: { ...customerPart, orders: 1 } }),
        "UTILITY",
      ),
    ).toBe(true);
  });

  it("leaves a customer out when a blank needs an Insider link", () => {
    const customer = { id: null, fullName: "Rahul", insiderCode: null };
    expect(campaignParams([{ kind: "firstName" }], customer, context)).toEqual([
      "Rahul",
    ]);
    expect(campaignParams([{ kind: "addressLink" }], customer, context)).toBe(
      null,
    );
    expect(campaignParams([{ kind: "insiderCode" }], customer, context)).toBe(
      null,
    );
  });

  it("fills order values from their latest order, or leaves them out", () => {
    const order = {
      number: "ONW1021",
      status: "confirmed",
      total: "₹4,150",
      items: "OnWei Flow Hot-shot x 1",
    };
    const buyer = {
      id: null,
      fullName: "Rahul Verma",
      insiderCode: null,
      order,
    };
    expect(
      campaignParams(
        [
          { kind: "firstName" },
          { kind: "orderNumber" },
          { kind: "orderStatus" },
          { kind: "orderItems" },
          { kind: "orderTotal" },
          { kind: "orderLink" },
        ],
        buyer,
        context,
      ),
    ).toEqual([
      "Rahul",
      "ONW1021",
      "confirmed",
      "OnWei Flow Hot-shot x 1",
      "₹4,150",
      "https://www.onwei.in/account/orders/ONW1021",
    ]);
    expect(
      campaignParams(
        [{ kind: "orderNumber" }],
        { ...buyer, order: null },
        context,
      ),
    ).toBe(null);
  });

  it("describes the selection in plain words", () => {
    expect(
      selectionLabel({ mode: "filter", filter: { group: "bought" } }),
    ).toBe("Bought something");
    expect(
      selectionLabel({
        mode: "filter",
        filter: { group: "insiders", from: "2026-11-01", q: "Priya" },
        except: ["a", "a", "b"],
      }),
    ).toBe(
      'Insiders, joined from 2026-11-01, matching "Priya", minus 2 unticked',
    );
    expect(selectionLabel({ mode: "picked", keys: ["a"] })).toBe(
      "1 picked person",
    );
  });
});

describe("Insiders WhatsApp send: button links", () => {
  const orderButton = {
    ...approved,
    buttonLinks: ["https://www.onwei.in/account/orders/{{1}}"],
  };

  it("suggests the order number for an order button", () => {
    expect(suggestCampaignFill(orderButton)[2]).toEqual({
      kind: "orderNumber",
    });
  });

  // 2026-12-14: an order button sent with the address code opened "Page not found".
  it("refuses the address code at the end of an order button", () => {
    expect(
      checkCampaignFill(
        orderButton,
        [
          { kind: "firstName" },
          { kind: "orderNumber" },
          { kind: "addressToken" },
        ],
        null,
      ),
    ).toMatch(/order number/);
    expect(
      checkCampaignFill(
        orderButton,
        [
          { kind: "firstName" },
          { kind: "orderNumber" },
          { kind: "orderNumber" },
        ],
        null,
      ),
    ).toBeNull();
  });
});
