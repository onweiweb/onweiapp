import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MrpOff, PriceTag, percentOff } from "./PriceTag";

afterEach(cleanup);

describe("PriceTag", () => {
  it("works out the whole percent off", () => {
    expect(percentOff(363300, 427500)).toBe(15);
    expect(percentOff(1000, 1000)).toBe(0);
    expect(percentOff(1000, null)).toBe(0);
  });

  it("shows today's price, the struck MRP and the % off", () => {
    const { container } = render(<PriceTag price={363300} mrp={427500} />);
    expect(container.textContent).toContain("₹3,633");
    expect(
      container.querySelector("s, del, .line-through")?.textContent,
    ).toContain("₹4,275");
    expect(container.textContent).toContain("15% off");
  });

  it("shows only the price when nothing is off", () => {
    const { container } = render(<PriceTag price={363300} mrp={363300} />);
    expect(container.textContent).toBe("₹3,633");
    const off = render(<MrpOff price={100} mrp={null} />);
    expect(off.container.textContent).toBe("");
  });
});
