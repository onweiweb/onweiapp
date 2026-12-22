import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProductVariantDTO } from "@onwei/core";

const track = vi.fn();
vi.mock("../../lib/analytics/track", () => ({
  track: (...args: unknown[]) => track(...args),
}));
let session: { signedIn: boolean; insider?: { code: string } | null } | null =
  null;
vi.mock("./commerce/CartProvider", () => ({ useCart: () => ({ session }) }));

import { ProductVariantProvider } from "./ProductVariantContext";
import { VariantPrice, type PriceBlock } from "./VariantPrice";

const variant = { id: "v1", attributes: {} } as unknown as ProductVariantDTO;
const show = (block: PriceBlock) =>
  render(
    <ProductVariantProvider
      variants={[variant]}
      formattedPrices={{ v1: "₹3,633" }}
    >
      <VariantPrice blocks={{ v1: block }} />
    </ProductVariantProvider>,
  );
const withInsider: PriceBlock = {
  selling: "₹3,633",
  mrp: "₹4,275",
  percentOff: 15,
  insider: "₹3,419",
  insiderPercent: 5,
  insiderNote: "extra 5% off for Onwei Insiders",
};

describe("VariantPrice, Become an Insider", () => {
  afterEach(() => {
    cleanup();
    track.mockReset();
    session = null;
  });

  it("links shoppers to the Insiders page under the Insider price", () => {
    show(withInsider);
    const link = screen.getByRole("link", { name: /become an insider/i });
    expect(link.getAttribute("href")).toBe("/insiders");
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith("insider_join_clicked", {
      from: "product_price",
    });
    // The tax line stays.
    expect(screen.getByText("Inclusive of all taxes")).toBeTruthy();
  });

  it("tells a signed-in Insider the price is theirs instead", () => {
    session = { signedIn: true, insider: { code: "WEI1234" } };
    show(withInsider);
    expect(
      screen.queryByRole("link", { name: /become an insider/i }),
    ).toBeNull();
    expect(screen.getByText(/you get the insider price/i)).toBeTruthy();
  });

  it("shows nothing about joining when there's no Insider price", () => {
    show({ ...withInsider, insider: null, insiderNote: null });
    expect(
      screen.queryByRole("link", { name: /become an insider/i }),
    ).toBeNull();
  });
});
