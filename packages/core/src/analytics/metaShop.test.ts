import { describe, expect, it } from "vitest";
import {
  META_EVENT_ID,
  metaAddToCartData,
  metaCartData,
  metaProductData,
} from "./metaShop";

const lines = [
  {
    variantId: "v1",
    productId: "p1",
    productName: "Mat",
    quantity: 2,
    total: 500000,
  },
  {
    variantId: "v2",
    productId: "p1",
    productName: "Mat",
    quantity: 1,
    total: 260000,
  },
  {
    variantId: "v3",
    productId: "p2",
    productName: "Paddle",
    quantity: 1,
    total: 699900,
  },
];

describe("metaAddToCartData", () => {
  it("counts only what was just added, at its price after discounts", () => {
    expect(metaAddToCartData(lines, "v1", 1)).toEqual({
      currency: "INR",
      value: 2500,
      content_type: "product",
      content_ids: ["p1"],
      content_name: "Mat",
      contents: [{ id: "p1", quantity: 1, item_price: 2500 }],
      num_items: 1,
    });
  });
  it("is null when the line isn't in the bag", () => {
    expect(metaAddToCartData(lines, "nope", 1)).toBeNull();
  });
});

describe("metaCartData", () => {
  it("groups options of one product and uses the bag's total", () => {
    const data = metaCartData(lines, 1459900);
    expect(data.value).toBe(14599);
    expect(data.content_ids).toEqual(["p1", "p2"]);
    expect(data.contents).toEqual([
      { id: "p1", quantity: 3, item_price: 2533.33 },
      { id: "p2", quantity: 1, item_price: 6999 },
    ]);
    expect(data.num_items).toBe(4);
  });
});

describe("metaProductData", () => {
  it("turns paise into rupees", () => {
    expect(
      metaProductData({ id: "p2", name: "Paddle", price: 699900 }).value,
    ).toBe(6999);
  });
});

describe("META_EVENT_ID", () => {
  it("takes uuids and order ids, not anything else", () => {
    expect(META_EVENT_ID.test(crypto.randomUUID())).toBe(true);
    expect(META_EVENT_ID.test("purchase-ONW1021")).toBe(true);
    expect(META_EVENT_ID.test("<script>")).toBe(false);
    expect(META_EVENT_ID.test("short")).toBe(false);
  });
});
