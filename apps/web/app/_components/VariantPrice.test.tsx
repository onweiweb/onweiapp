import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProductVariantDTO } from "@onwei/core";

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

describe("VariantPrice, no Insider lines (owner, 2026-12-24)", () => {
  afterEach(() => {
    cleanup();
    session = null;
  });

  it("shows today's price, MRP and % off, with no Insider price or join link", () => {
    show(withInsider);
    expect(screen.getByText("₹3,633")).toBeTruthy();
    expect(screen.getByText("MRP ₹4,275")).toBeTruthy();
    expect(screen.getByText("15% off")).toBeTruthy();
    expect(screen.queryByText(/insider/i)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Inclusive of all taxes")).toBeTruthy();
  });

  it("shows no Insider line to a signed-in Insider either", () => {
    session = { signedIn: true, insider: { code: "WEI1234" } };
    show(withInsider);
    expect(screen.queryByText(/insider|yours/i)).toBeNull();
  });
});
