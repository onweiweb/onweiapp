import { describe, expect, it } from "vitest";
import { readReviewLinkToken, reviewLinkToken } from "./reviewRequest";

describe("review links", () => {
  it("reads back the order and product it was made for", () => {
    const token = reviewLinkToken("order1", "product1", "secret");
    expect(readReviewLinkToken(token, "secret")).toEqual({
      orderId: "order1",
      productId: "product1",
    });
  });

  it("refuses a changed link or a different secret", () => {
    const token = reviewLinkToken("order1", "product1", "secret");
    const other = reviewLinkToken("order2", "product1", "secret");
    const forged = `${other.split(".")[0]}.${token.split(".")[1]}`;
    expect(readReviewLinkToken(forged, "secret")).toBeNull();
    expect(readReviewLinkToken(token, "another")).toBeNull();
    expect(readReviewLinkToken("nonsense", "secret")).toBeNull();
  });
});
